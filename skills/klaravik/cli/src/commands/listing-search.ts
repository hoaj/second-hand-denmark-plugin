import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listAuctions from "../operations/listAuctions";
import listCategoryAuctions from "../operations/listCategoryAuctions";
import listSoldAuctions from "../operations/listSoldAuctions";
import listSoldCategoryAuctions from "../operations/listSoldCategoryAuctions";
import { PAGE_SIZE, REGIONS, SITE, SORT, flatCategories, pageTotal, toListings } from "../lib/klaravik";

const listing = z.object({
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
  bids: z.number().nullable(),
  reserve: z.enum(["none", "reached", "not-reached"]).nullable(),
});

export default defineCommand({
  name: "listing search",
  summary: "Search Klaravik's open auctions (or, with --sold, the recently sold ones) by text, category, region, reserve and current bid; 60 a page",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional: without --query and --category it lists every open auction)"),
    category: z.string().min(1).optional().describe("a category id as `category list` prints it (entreprenor, entreprenor/gravemaskiner)"),
    minPrice: z.coerce.number().int().nonnegative().optional().describe("lowest current bid in whole kroner; Klaravik cannot filter by price, so this filters the page's own results (total is then null)"),
    maxPrice: z.coerce.number().int().nonnegative().optional().describe("highest current bid in whole kroner; filters the page's own results, like --min-price"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc", "ending-soon"]).optional().describe("relevance (Klaravik's default order: highest bid first), newest, price-asc, price-desc or ending-soon"),
    page: z.coerce.number().int().positive().optional().describe("1-based page number"),
    region: z.enum(["hovedstaden", "sjaelland", "syddanmark", "midtjylland", "nordjylland"]).optional().describe("only auctions located in this Danish region (open auctions only)"),
    reserve: z.enum(["none", "reached"]).optional().describe("none: auctions without a reserve price; reached: the reserve price is reached (open auctions only)"),
    sold: z.boolean().optional().describe("search the recently ended, sold auctions instead of the open ones"),
  }),
  uses: [listAuctions, listCategoryAuctions, listSoldAuctions, listSoldCategoryAuctions],
  output: z.object({
    site: z.string().min(1),
    total: z.number().nullable(),
    page: z.number().int().positive(),
    hasMore: z.boolean(),
    listings: z.array(listing),
  }),
  run: async (args, { call }) => {
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.sold && (args.region || args.reserve)) inputFailure("--region and --reserve filter open auctions only; leave them out with --sold.");
    const page = args.page ?? 1;
    const query = {
      searchtext: args.query,
      setsortflag: args.sort && args.sort !== "relevance" ? SORT[args.sort] : undefined,
      curpage: page > 1 ? String(page) : undefined,
    };
    const open = { ...query, region: args.region ? REGIONS[args.region] : undefined, reserve: args.reserve };

    let result;
    if (args.category) {
      // An unknown category redirects to the front page, so check the id against the tree first.
      const { categories } = await call(listAuctions, { searchtext: args.query });
      if (!flatCategories(categories).some((c) => c.id === args.category)) {
        inputFailure(`No category ${args.category}: run \`category list\` to see the ids.`);
      }
      result = args.sold
        ? await call(listSoldCategoryAuctions, { category: args.category, ...query })
        : await call(listCategoryAuctions, { category: args.category, ...open });
    } else {
      result = args.sold ? await call(listSoldAuctions, query) : await call(listAuctions, open);
    }

    const siteTotal = pageTotal(result);
    const priceFilter = args.minPrice !== undefined || args.maxPrice !== undefined;
    const listings = toListings(result).filter(
      (l) =>
        !priceFilter ||
        (l.priceDKK !== null && (args.minPrice === undefined || l.priceDKK >= args.minPrice) && (args.maxPrice === undefined || l.priceDKK <= args.maxPrice)),
    );
    return {
      site: SITE,
      total: priceFilter ? null : siteTotal,
      page,
      hasMore: siteTotal !== null && page * PAGE_SIZE < siteTotal,
      listings,
    };
  },
});
