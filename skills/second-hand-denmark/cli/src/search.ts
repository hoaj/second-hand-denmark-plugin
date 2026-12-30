// `search`: runs every site skill in scope at once, each with its own category id, and merges the listings.
import { z } from "zod";
import { failureReason, type Run } from "./runner";
import { MIXED_SITES, PRIVATE_FLAG_SITES, findPlace, type Place } from "./sites";
import { OPT_IN_SITES, SITES, WHOLE_SITE, WHOLE_SITE_NEEDS_QUERY, siteCategory, type SiteName } from "./taxonomy";

export const SORTS = ["relevance", "newest", "price-asc", "price-desc"] as const;
export type Sort = (typeof SORTS)[number];
export const SITE_TIMEOUT_MS = 90_000;

const nullish = <T extends z.ZodTypeAny>(t: T) => t.nullish().transform((v) => v ?? null);

/** The shared listing fields every site skill prints; extras (an auction's endsAt) are dropped. */
export const Listing = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string().min(1),
  priceDKK: nullish(z.number()),
  location: nullish(z.string()),
  publishedAt: nullish(z.string()),
  imageUrl: nullish(z.string()),
  condition: nullish(z.string()),
  sellerType: nullish(z.enum(["private", "business"])),
  shipping: nullish(z.boolean()),
});
export type Listing = z.infer<typeof Listing>;
// Facebook adds `note` when a sign-in wall cut a run short.
const SearchOutput = z.object({ total: nullish(z.number()), listings: z.array(Listing), note: z.string().optional() });

export type SiteListing = { site: SiteName } & Listing;
export type SiteStatus = {
  site: SiteName;
  status: "ok" | "skipped" | "failed";
  reason: string | null;
  total: number | null;
  count: number;
  exitCode: number | null;
};
export type SearchOptions = {
  query?: string;
  category: string;
  minPrice?: number;
  maxPrice?: number;
  sort: Sort;
  sites: SiteName[];
  location?: Place;
  page: number;
};

/** The argv for one site, or why it is skipped; `notes` are said in the site's reason when it ran. */
export function planSite(site: SiteName, o: SearchOptions): { args: string[]; notes: string[] } | { skip: string } {
  const args = ["listing", "search"];
  const notes: string[] = [];
  const id = siteCategory(o.category, site);
  if (id === null) return { skip: "category not on this site" };
  if (id !== WHOLE_SITE) args.push("--category", id);
  else if (!o.query && WHOLE_SITE_NEEDS_QUERY.includes(site)) return { skip: "the whole site is this category, with no single category id: give --query to search it" };
  if (o.query) args.push("--query", o.query);
  if (o.minPrice !== undefined) args.push("--min-price", String(o.minPrice));
  if (o.maxPrice !== undefined) args.push("--max-price", String(o.maxPrice));
  args.push("--sort", o.sort, "--page", String(o.page));
  if (PRIVATE_FLAG_SITES.includes(site)) args.push("--seller", "private");
  if (site === "facebook-marketplace") notes.push("Facebook cannot tell private sellers from businesses: some listings may be dealers'");
  if (o.location) {
    if (site === "facebook-marketplace") {
      if (!o.location.facebook) return { skip: `Facebook has no city page near ${o.location.name} to search from` };
      args.push("--location", o.location.input);
    } else if (site === "dba") args.push("--region", o.location.dba);
    else if (site === "guloggratis") args.push("--region", o.location.guloggratis);
    else if (site === "bilbasen") args.push("--region", o.location.bilbasen);
    else notes.push("--location not applied: this site has no location filter");
  } else if (site === "facebook-marketplace") notes.push("centred on København: give --location for another place");
  return { args, notes };
}

async function searchSite(run: Run, site: SiteName, o: SearchOptions, timeoutMs: number): Promise<{ status: SiteStatus; listings: Listing[] }> {
  const none = (status: "skipped" | "failed", reason: string, exitCode: number | null = null) => ({
    status: { site, status, reason, total: null, count: 0, exitCode },
    listings: [],
  });
  const plan = planSite(site, o);
  if ("skip" in plan) return none("skipped", plan.skip);
  let r;
  try {
    r = await run(site, plan.args, timeoutMs);
  } catch (e) {
    return none("failed", (e as Error).message);
  }
  if (r.code !== 0) return none("failed", failureReason(r, timeoutMs), r.code);
  let parsed;
  try {
    parsed = SearchOutput.safeParse(JSON.parse(r.stdout));
  } catch {
    parsed = null;
  }
  if (!parsed?.success) {
    const why = parsed ? parsed.error.issues[0] : undefined;
    const where = why ? ` (${why.path.join(".")}: ${why.message})` : "";
    return none("failed", `unexpected output${where}`, 0);
  }
  const { total, note } = parsed.data;
  // Private sellers only: the site's own filter decides, and a listing it marks as a business's is dropped anyway.
  const listings = MIXED_SITES.includes(site) ? parsed.data.listings.filter((l) => l.sellerType !== "business") : parsed.data.listings;
  const notes = note ? [...plan.notes, note] : plan.notes;
  return { status: { site, status: "ok", reason: notes.join("; ") || null, total, count: listings.length, exitCode: 0 }, listings };
}

/** One list from each site's own order: the first of every site, then the second of every site, and so on. */
export function interleave(perSite: { site: SiteName; listings: Listing[] }[]): SiteListing[] {
  const out: SiteListing[] = [];
  const longest = Math.max(0, ...perSite.map((s) => s.listings.length));
  for (let i = 0; i < longest; i++) {
    for (const s of perSite) if (i < s.listings.length) out.push({ site: s.site, ...s.listings[i]! });
  }
  return out;
}

const time = (l: SiteListing) => {
  const t = l.publishedAt ? Date.parse(l.publishedAt) : NaN;
  return Number.isNaN(t) ? null : t;
};

/** Merges the sites' listings: interleaved for relevance, else sorted with nulls last (ties keep the interleaved order). */
export function merge(perSite: { site: SiteName; listings: Listing[] }[], sort: Sort): SiteListing[] {
  const all = interleave(perSite);
  const by = (value: (l: SiteListing) => number | null, dir: 1 | -1) =>
    all.sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
      return (x - y) * dir;
    });
  if (sort === "newest") return by(time, -1);
  if (sort === "price-asc") return by((l) => l.priceDKK, 1);
  if (sort === "price-desc") return by((l) => l.priceDKK, -1);
  return all;
}

export async function search(run: Run, o: SearchOptions, timeoutMs = SITE_TIMEOUT_MS) {
  const results = await Promise.all(o.sites.map((site) => searchSite(run, site, o, timeoutMs)));
  return {
    query: o.query ?? null,
    category: o.category,
    sort: o.sort,
    sites: results.map((r) => r.status),
    listings: merge(
      results.map((r) => ({ site: r.status.site, listings: r.listings })),
      o.sort,
    ),
  };
}

/** --sites as given: comma-separated skill names. */
export function parseSites(value: string | undefined): SiteName[] {
  if (value === undefined) return SITES.filter((s) => !OPT_IN_SITES.includes(s));
  const names = value.split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = names.filter((n) => !(SITES as readonly string[]).includes(n));
  if (unknown.length || !names.length) throw new InputError(`unknown site ${unknown.join(", ") || "(none)"}; sites: ${SITES.join(", ")}`);
  return [...new Set(names)] as SiteName[];
}

export function parseLocation(value: string | undefined): Place | undefined {
  if (value === undefined) return undefined;
  const place = findPlace(value);
  if (!place) throw new InputError(`unknown --location "${value}": give a Danish town, village or postcode (facebook-marketplace's \`location list --query <part of the name>\` lists them; "Viby, Aarhus" when names repeat)`);
  return place;
}

export class InputError extends Error {}
