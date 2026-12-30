import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import autocomplete from "../operations/autocomplete";
import listCategories from "../operations/listCategories";
import searchAuction from "../operations/searchAuction";
import searchCategory from "../operations/searchCategory";
import { CATEGORY_ID, REGIONS, SITE, categoryId, lotCount, toListing } from "../lib/dab";

// The site orders lots by when they end (hammerslag) or by lot number; it has no price or date order.
const ORDER = { relevance: undefined, newest: "hammerstroke_desc", "ending-soon": "hammerstroke_asc", "price-asc": undefined, "price-desc": undefined } as const;
const STATUS = { open: "1", closed: "0", all: "2" } as const;
const MAX_AUCTIONS = 3; // a search without --category reads at most this many auctions' pages

export default defineCommand({
  name: "listing search",
  summary:
    "Search lots in Auktionshuset dab's online auctions by a word and/or category, with price, region, status and sort; 48 a page with --category, else up to 48 a page from each of the first 3 auctions that hold matching lots",
  args: z.object({
    query: z.string().min(1).optional().describe("words in the lot's title, e.g. cykel (optional when --category is given)"),
    category: z.string().min(1).optional().describe("a category id as `category list` prints it, e.g. sport-fritid-1"),
    minPrice: z.number().int().min(0).optional().describe("lowest current bid in whole kroner; the site has no price filter, so this filters the lots of the page read"),
    maxPrice: z.number().int().min(0).optional().describe("highest current bid in whole kroner; filters the page read, lots without a bid pass"),
    sort: z
      .enum(["relevance", "newest", "ending-soon", "price-asc", "price-desc"])
      .optional()
      .describe("relevance (default), newest (latest end first), ending-soon, or price-asc/price-desc, which order only the lots of the page read: the site has no price order"),
    page: z.number().int().positive().optional().describe("page number, 1-based (default 1); without --category, page n holds page n of each of the up to 3 auctions searched"),
    region: z.enum(["nordjylland", "midtjylland", "soenderjylland", "sjaelland"]).optional().describe("with --category: only auctions in nordjylland, midtjylland, soenderjylland or sjaelland"),
    status: z.enum(["open", "closed", "all"]).optional().describe("open lots (default), closed ones, or all"),
  }),
  uses: [listCategories, searchCategory, autocomplete, searchAuction],
  output: z.object({
    site: z.string().min(1),
    total: z.number().nullable(),
    page: z.number().int().positive(),
    hasMore: z.boolean(),
    listings: z.array(
      z.object({
        id: z.string().min(1),
        url: z.string().min(1),
        title: z.string().min(1),
        priceDKK: z.number().nullable(),
        location: z.string().nullable(),
        publishedAt: z.string().nullable(),
        imageUrl: z.string().nullable(),
        condition: z.string().nullable(),
        sellerType: z.enum(["private", "business"]).nullable(),
        shipping: z.boolean().nullable(),
        endsAt: z.string().nullable(),
        totalDKK: z.number().nullable(),
      }),
    ),
  }),
  run: async (a, { call }) => {
    if (!a.query && !a.category) inputFailure("Give --query, --category or both.");
    if (a.minPrice !== undefined && a.maxPrice !== undefined && a.minPrice > a.maxPrice) inputFailure("--min-price is above --max-price.");
    if (a.category !== undefined && !CATEGORY_ID.test(a.category)) inputFailure("--category takes an id as `category list` prints it, e.g. sport-fritid-1.");
    if (a.region && !a.category) inputFailure("--region works only with --category: the site filters regions on its category pages.");
    const page = a.page ?? 1;
    const sort = a.sort ?? "relevance";
    const status = STATUS[a.status ?? "open"];

    let total: number | null = null;
    let hasMore = false;
    let cards: ReturnType<typeof toListing>[] = [];
    if (a.category) {
      const { categories } = await call(listCategories, {});
      if (!categories.some((c) => categoryId(c.href) === a.category)) inputFailure(`No category ${a.category}: run \`category list\` to see the ids.`);
      const r = await call(searchCategory, {
        slug: a.category,
        search: a.query,
        regions: a.region ? [REGIONS[a.region]] : undefined,
        auctionStatus: status,
        orderby: ORDER[sort],
        page: page > 1 ? String(page) : undefined,
      });
      total = lotCount(r.count);
      hasMore = r.next !== null;
      cards = r.lots.map(toListing);
    } else {
      // The site-wide lot search (/lot/?search=) is disallowed by robots.txt: find the auctions that hold
      // matching lots through the search box's suggestions, then search inside the first few of them.
      // Page n is page n of each of those auctions; one past its last page answers with no lots.
      const hits = await call(autocomplete, { term: a.query! });
      const auctions = [
        ...new Set(hits.filter((h) => h.type === "lot").flatMap((h) => h.url.match(/^\/auktioner\/([^/]+)\/lots\//)?.[1] ?? [])),
      ];
      for (const slug of auctions.slice(0, MAX_AUCTIONS)) {
        const r = await call(searchAuction, {
          slug,
          search: a.query,
          auctionStatus: status,
          orderby: ORDER[sort],
          page: page > 1 ? String(page) : undefined,
        });
        if (r.next !== null) hasMore = true;
        cards.push(...r.lots.map(toListing));
      }
    }

    const seen = new Set<string>();
    let listings = cards
      .filter((l) => !seen.has(l.id) && seen.add(l.id))
      .filter((l) => (a.minPrice ? (l.priceDKK ?? 0) >= a.minPrice : true) && (a.maxPrice !== undefined ? (l.priceDKK ?? 0) <= a.maxPrice : true));
    if (sort === "price-asc" || sort === "price-desc") {
      const dir = sort === "price-asc" ? 1 : -1;
      listings = [...listings].sort((x, y) => dir * ((x.priceDKK ?? 0) - (y.priceDKK ?? 0)));
    }
    return { site: SITE, total, page, hasMore, listings: listings.map(({ closed, ...l }) => l) };
  },
});
