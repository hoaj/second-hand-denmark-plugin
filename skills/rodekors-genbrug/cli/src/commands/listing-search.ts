import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchProducts from "../operations/searchProducts";
import { LISTING_ATTRIBUTES, SITE, quoted, toListing, withKey } from "../lib/clerk";

const PAGE_SIZE = 24;
const SORT = { relevance: undefined, newest: "created_at:desc", "price-asc": "price:asc", "price-desc": "price:desc" } as const;
// The site's own condition values (ny_stand), as `condition` prints them.
const CONDITION = {
  new: ["Aldrig brugt"],
  "like-new": ["Næsten som ny - Ingen brugstegn"],
  good: ["Lettere brugt", "God men brugt"],
  worn: ["Med brugstegn eller skønhedsfejl"],
} as const;

const kroner = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search Røde Kors Genbrug's webshop by text, category, price, condition, shop and delivery; 24 items a page, in-stock only",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given); the site's matching is fuzzy"),
    category: z.string().optional().describe("a category id as `category list` prints it (294970327214 is Sofaer)"),
    minPrice: kroner.optional().describe("lowest price in whole kroner"),
    maxPrice: kroner.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).max(200).default(1).describe("1-based page of 24"),
    condition: z.enum(["new", "like-new", "good", "worn"]).optional().describe("new (Aldrig brugt), like-new (Næsten som ny), good (Lettere brugt, God men brugt) or worn (Med brugstegn eller skønhedsfejl)"),
    shop: z.string().min(1).optional().describe("only one Red Cross shop, exactly as `location` prints it, e.g. \"Røde Kors Kolding (621)\""),
    shipping: z.boolean().optional().describe("only items that can be delivered (leaves out Click & Collect only)"),
  }),
  uses: [searchProducts],
  output: z.object({
    site: z.string().min(1),
    total: z.number().nullable(),
    page: z.number().positive(),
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
  run: async (args, { call, session }) => {
    if (!args.query && !args.category) inputFailure("Give --query, --category or both.");
    if (args.category && !/^\d+$/.test(args.category)) inputFailure("--category takes a numeric id as `category list` prints it, such as 294970327214.");
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.shop && /["\\]/.test(args.shop)) inputFailure("--shop takes a shop name as `location` prints it, without quotes.");
    const filters = [
      args.category && `categories in [${args.category}]`,
      args.minPrice !== undefined && `price >= ${args.minPrice}`,
      args.maxPrice !== undefined && `price <= ${args.maxPrice}`,
      args.condition && `ny_stand in [${CONDITION[args.condition].map(quoted).join(", ")}]`,
      args.shop && `vendor = ${quoted(args.shop)}`,
      args.shipping && `levering_eller_afhentning in ["Levering", "Afhentning og levering"]`,
    ].filter((f): f is string => Boolean(f));
    const offset = (args.page - 1) * PAGE_SIZE;
    const r = await withKey(session, (key) => call(searchProducts, {
      key,
      query: args.query ?? "",
      attributes: LISTING_ATTRIBUTES,
      limit: PAGE_SIZE,
      offset,
      filter: filters.length ? filters.map((f) => `(${f})`).join(" and ") : undefined,
      sort: SORT[args.sort],
    }));
    const { result, estimated_total_count: total } = r.results.products;
    const seen = new Set<number>();
    const listings = result.filter((p) => !seen.has(p.id) && seen.add(p.id)).map(toListing);
    return { site: SITE, total, page: args.page, hasMore: offset + result.length < total, listings };
  },
});
