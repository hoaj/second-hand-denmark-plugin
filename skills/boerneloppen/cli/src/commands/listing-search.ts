import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import searchWebshop from "../operations/searchWebshop";
import searchCategory from "../operations/searchCategory";
import searchSubcategory from "../operations/searchSubcategory";
import { absolute, kroner, store, type Listing } from "../lib/webshop";

// The 16 stores in the site's store picker (select#storeId), by town.
const STORES: Record<string, string> = {
  Aalborg: "10", Aarhus: "15", Amager: "23", Helsingør: "12", Herning: "20", Holbæk: "6", Horsens: "18", Kolding: "11",
  Lyngby: "21", Næstved: "16", Odense: "5", Randers: "3", Slagelse: "2", Valby: "1", Vallensbæk: "14", Vanløse: "9",
};
// Clothing sizes in the size picker of a clothing subcategory (select[name=webshop_specification]).
const SIZES: Record<string, string> = {
  Prematur: "1", ...Object.fromEntries(Array.from({ length: 23 }, (_, i) => [String(44 + 6 * i), String(2 + i)])), XS: "60", S: "61", M: "62", Onesize: "25",
};
// The site sorts by its own default order, name or price: it has no newest-first order.
const SORT = { relevance: undefined, newest: undefined, "price-asc": "price_asc", "price-desc": "price_desc" } as const;

const fold = (s: string) => s.trim().toLowerCase().replace(/æ/g, "ae").replace(/ø|oe/g, "o").replace(/å|aa/g, "a");
const kr = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search Børneloppen's webshop (all 16 stores): 20 listings a page with price, store, image and URL",
  args: z.object({
    query: z.string().min(1).optional().describe("free text, matched against the item's name (optional when --category or --store is given)"),
    category: z.string().optional().describe("a category id as `category list` prints it: toj, or toj/flyverdragter"),
    minPrice: kr.optional().describe("lowest price in whole kroner; the site has no price filter, so this filters each page of 20 and a page may hold fewer"),
    maxPrice: kr.optional().describe("highest price in whole kroner; filters each page of 20, as --min-price"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc; the site has no newest order, so newest gives its default order"),
    page: z.coerce.number().int().min(1).default(1).describe("1-based page of 20"),
    store: z.string().optional().describe(`one store, by town: ${Object.keys(STORES).join(", ")}`),
    size: z.string().optional().describe(`a clothing size, with a clothing subcategory such as --category toj/flyverdragter: ${Object.keys(SIZES).join(", ")}`),
  }),
  uses: [searchWebshop, searchCategory, searchSubcategory],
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
      }),
    ),
  }),
  run: async (args, { call, note }) => {
    if (!args.query && !args.category && !args.store) inputFailure("Give --query, --category or --store.");
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    let storeId: string | undefined;
    if (args.store !== undefined) {
      storeId = /^\d+$/.test(args.store) ? args.store : Object.entries(STORES).find(([town]) => fold(town) === fold(args.store!))?.[1];
      if (!storeId) inputFailure(`No store named ${JSON.stringify(args.store)}. The stores: ${Object.keys(STORES).join(", ")}.`);
    }
    let sizeId: string | undefined;
    if (args.size !== undefined) {
      sizeId = Object.entries(SIZES).find(([label]) => label.toLowerCase() === args.size!.trim().toLowerCase())?.[1];
      if (!sizeId) inputFailure(`No size ${JSON.stringify(args.size)}. The sizes: ${Object.keys(SIZES).join(", ")}.`);
      // The site only filters by size on a clothing subcategory's page; elsewhere it ignores the size.
      if (!/^\/?(webshop\/)?toj\/[a-z0-9-]+\/?$/.test(args.category?.trim() ?? "")) inputFailure("--size needs a clothing subcategory, such as --category toj/flyverdragter: see `category list --parent toj`.");
    }
    if (args.sort === "newest") note("Børneloppen has no newest-first order: the listings come in the site's default order.");

    const q = { query: args.query, store: storeId, size: sizeId, sort: SORT[args.sort], page: args.page > 1 ? String(args.page) : undefined };
    let result: Listing;
    if (args.category === undefined) result = await call(searchWebshop, q);
    else {
      const m = /^([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(args.category.trim().replace(/^\/?(webshop\/)?|\/$/g, ""));
      if (!m) inputFailure("--category takes an id as `category list` prints it: toj, or toj/flyverdragter.");
      const [, category, subcategory] = m;
      // A path the site has no category for answers 404: the user's input, not Drift. The daily check calls these
      // Operations with ids from the site's own filter, so a moved page stays Drift there.
      result = await (subcategory ? call(searchSubcategory, { category: category!, subcategory, ...q }) : call(searchCategory, { category: category!, ...q })).catch((e) => {
        if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) inputFailure("No category with that --category id: see `category list`.");
        throw e;
      });
    }

    const seen = new Set<string>();
    const listings = result.products
      .filter((p) => !seen.has(p.id) && seen.add(p.id))
      .map((p) => ({
        id: p.id,
        url: absolute(p.href),
        title: p.title,
        priceDKK: kroner(p.price),
        location: store(p.location),
        publishedAt: null,
        imageUrl: p.image ? absolute(p.image) : null,
        condition: null,
        // Private stand renters' items, sold by the store on commission (the site's terms).
        sellerType: "private" as const,
        // The webshop ships, or the buyer collects in the store (Click & Collect).
        shipping: true,
      }))
      .filter((l) => (args.minPrice === undefined || (l.priceDKK ?? -1) >= args.minPrice) && (args.maxPrice === undefined || (l.priceDKK ?? Infinity) <= args.maxPrice));
    return { site: "boerneloppen", total: null, page: args.page, hasMore: result.hasNext === "1", listings };
  },
});
