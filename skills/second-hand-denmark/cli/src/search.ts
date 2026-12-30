// `search`: runs every site skill in scope at once, each with its own category id, and merges the listings.
import { z } from "zod";
import { failureReason, type Run } from "./runner";
import { PLACES, findPlace, type Place } from "./sites";
import { SITES, WHOLE_SITE, siteCategory, type SiteName } from "./taxonomy";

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
const SearchOutput = z.object({ total: nullish(z.number()), listings: z.array(Listing) });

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
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  sort: Sort;
  sites: SiteName[];
  location?: Place;
  page: number;
};

/** The argv for one site, or why it is skipped; `note` is said in the site's reason when it ran. */
export function planSite(site: SiteName, o: SearchOptions): { args: string[]; note: string | null } | { skip: string } {
  const args = ["listing", "search"];
  if (o.category) {
    const id = siteCategory(o.category, site);
    if (id === null) return { skip: "category not on this site" };
    if (id === WHOLE_SITE) {
      if (!o.query) return { skip: "the whole site is this category, with no single category id: give --query to search it" };
    } else args.push("--category", id);
  }
  if (site === "facebook-marketplace" && o.page > 1) return { skip: "Facebook has one page of results" };
  if (o.query) args.push("--query", o.query);
  if (o.minPrice !== undefined) args.push("--min-price", String(o.minPrice));
  if (o.maxPrice !== undefined) args.push("--max-price", String(o.maxPrice));
  args.push("--sort", o.sort, "--page", String(o.page));
  let note: string | null = null;
  if (o.location) {
    if (site === "facebook-marketplace") args.push("--location", o.location.facebook);
    else if (site === "dba") args.push("--region", o.location.dba);
    else if (site === "guloggratis") args.push("--region", o.location.guloggratis);
    else note = "--location not applied: this site has no location filter";
  }
  return { args, note };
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
  const { total, listings } = parsed.data;
  return { status: { site, status: "ok", reason: plan.note, total, count: listings.length, exitCode: 0 }, listings };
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
    category: o.category ?? null,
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
  if (value === undefined) return [...SITES];
  const names = value.split(",").map((s) => s.trim()).filter(Boolean);
  const unknown = names.filter((n) => !(SITES as readonly string[]).includes(n));
  if (unknown.length || !names.length) throw new InputError(`unknown site ${unknown.join(", ") || "(none)"}; sites: ${SITES.join(", ")}`);
  return [...new Set(names)] as SiteName[];
}

export function parseLocation(value: string | undefined): Place | undefined {
  if (value === undefined) return undefined;
  const place = findPlace(value);
  if (!place) throw new InputError(`unknown --location "${value}"; one of: ${PLACES.map((p) => p.name).join(", ")}`);
  return place;
}

export class InputError extends Error {}
