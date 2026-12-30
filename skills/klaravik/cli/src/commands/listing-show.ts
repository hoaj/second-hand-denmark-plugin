import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getAuction from "../operations/getAuction";
import getAuctionStatus from "../operations/getAuctionStatus";
import listAuctions from "../operations/listAuctions";
import listSoldAuctions from "../operations/listSoldAuctions";
import { ORIGIN, SITE } from "../lib/klaravik";

const RESERVE: Record<string, string> = { NOTREACHED: "ikke opnået", REACHED: "opnået", NONE: "ingen reservepris" };

/** The page's slug (1453777-minigraver-kubota-kx042-4-1-styk) from a klaravik.dk URL, or the bare id. */
function parseId(input: string): { id: string; slug?: string } | undefined {
  const s = input.trim();
  if (/^\d+$/.test(s)) return { id: s };
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return undefined;
  }
  if (!/(^|\.)klaravik\.dk$/.test(url.hostname)) return undefined;
  const m = /^\/auction\/product\/((\d+)-[^/]+)\/?$/.exec(url.pathname);
  return m ? { id: m[2]!, slug: m[1]! } : undefined;
}

export default defineCommand({
  name: "listing show",
  summary: "One auction: title, current bid, description, condition, place, start and end, images, category, specs, VAT, reserve and whether it is sold",
  args: z.object({ id: z.string().min(1).describe("the auction's id or its klaravik.dk URL, as `listing search` lists them") }),
  uses: [listAuctions, listSoldAuctions, getAuction, getAuctionStatus],
  output: z.object({
    site: z.string().min(1),
    id: z.string().min(1),
    url: z.string().min(1),
    title: z.string().min(1),
    priceDKK: z.number().nullable(),
    description: z.string().nullable(),
    condition: z.string().nullable(),
    location: z.string().nullable(),
    publishedAt: z.string().nullable(),
    endsAt: z.string().nullable(),
    images: z.array(z.string()),
    category: z.string().nullable(),
    sold: z.boolean().nullable(),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  }),
  run: async (args, { call }) => {
    const parsed = parseId(args.id);
    if (!parsed) inputFailure("--id takes an auction's number or its klaravik.dk URL, as `listing search` lists them.");
    let slug = parsed.slug;
    if (!slug) {
      // The page's address needs the title's slug: find the auction by its number among the open, then the sold ones.
      const find = (r: { listings: { cardId: string; href: string }[] }) =>
        r.listings.find((l) => l.cardId === `product_card--${parsed.id}`)?.href.match(/\/auction\/product\/([^/]+)\//)?.[1];
      slug = find(await call(listAuctions, { searchtext: parsed.id })) ?? find(await call(listSoldAuctions, { searchtext: parsed.id }));
      if (!slug) inputFailure("No open or recently sold auction with that --id. Take one from `listing search`.");
    }
    // A URL whose auction is gone (or whose slug is wrong) answers 404: that is the user's input, not Drift. The daily
    // check calls the page with a slug from the list, so a moved page stays Drift.
    const page = await call(getAuction, { slug }).catch((e) => {
      if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) inputFailure("No auction at that --id URL: it never existed or was taken down. Take one from `listing search`.");
      throw e;
    });
    const status = (await call(getAuctionStatus, { id: parsed.id })).response;

    const p = page.product;
    const pair = (name: string | null, value: string | null) => {
      const n = name?.replace(/:\s*$/, "").trim();
      return n && value !== null ? [{ name: n, value: value.trim() }] : [];
    };
    const attributes = [
      ...page.highlights.flatMap((a) => pair(a.key, a.value)),
      ...page.specs.flatMap((a) => pair(a.key, a.value)),
      ...page.conditionNotes.flatMap((a) => pair(a.key, a.value)),
      ...page.conditionChecks.flatMap((a) => pair(a.key, a.value)),
      ...pair("Sælgers branche", page.sellerKind),
      ...pair("Moms", status.vat === null || status.vat === undefined ? null : status.vat > 0 ? `${status.vat}% tillægges` : "ingen moms"),
      ...pair("Reservepris", status.reservePriceStatus ? (RESERVE[status.reservePriceStatus] ?? status.reservePriceStatus) : null),
      ...pair("Antal bud", status.biddingBox?.noBids == null ? null : String(status.biddingBox.noBids)),
    ];
    const ldPrice = p.offers.price ? Number(p.offers.price) : NaN;
    const bid = status.bidBox?.bid ?? null;
    const availability = p.offers.availability ?? "";
    const crumbs = (page.breadcrumbs?.itemListElement ?? []).filter((c) => {
      const path = new URL(c.item["@id"], ORIGIN).pathname;
      return path !== "/auction/" && path !== "/auction/closed/" && !path.startsWith("/auction/product/");
    });
    const end = status.closeBox?.auctionEndTimeUnix;
    return {
      site: SITE,
      id: parsed.id,
      url: new URL(p.url, ORIGIN).href,
      title: p.name,
      priceDKK: bid ?? (Number.isFinite(ldPrice) ? ldPrice : null),
      description: p.description?.trim() || null,
      condition: page.conditionNotes.find((a) => /nuværende ejer/i.test(a.key ?? "") && !/kommentar/i.test(a.key ?? ""))?.value ?? (/UsedCondition/.test(p.offers.itemCondition ?? "") ? "Brugt" : null),
      location: page.place?.replace(/\.\s*$/, "") || null,
      publishedAt: page.start,
      endsAt: end ? new Date(end * 1000).toISOString() : (p.offers.priceValidUntil ?? null),
      images: [...new Set(page.images.filter((u) => /(^|\.)klaravik\.com$/.test(new URL(u, ORIGIN).hostname)))],
      category: crumbs.length ? crumbs.map((c) => c.name).join(" > ") : null,
      sold: /SoldOut/i.test(availability) ? true : /InStock/i.test(availability) ? false : null,
      attributes,
    };
  },
});
