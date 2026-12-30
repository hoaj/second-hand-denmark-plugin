import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import { findNode } from "../lib/tree";

const SORT = { relevance: "RELEVANCE", newest: "PUBLISHED_DESC", "price-asc": "PRICE_ASC", "price-desc": "PRICE_DESC" } as const;
const CONDITION = { new: "1", "like-new": "2", good: "3", worn: "4", "for-repair": "5" } as const;
const SELLER = { private: "1", business: "3" } as const;
const TYPE = { sale: "1", free: "2", wanted: "3" } as const;
// A category id's first digit is its level, and the level names the query parameter.
const CATEGORY_PARAM = { "0": "category", "1": "sub_category", "2": "product_category" } as const;

const kroner = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search DBA's marketplace by text, category, price, region, condition, seller and listing type; about 50 listings a page",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given)"),
    category: z.string().optional().describe("a category id as `category list` prints it (0.78, 1.78.7756, 2.78.7756.8374)"),
    minPrice: kroner.optional().describe("lowest price in whole kroner"),
    maxPrice: kroner.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).max(50).default(1).describe("1-based page; DBA stops at page 50"),
    region: z.string().optional().describe("a location id: a region (0.200001 København og omegn, 0.200006 Østjylland; SKILL.md lists them) or a town (1.200001.<n>)"),
    condition: z.enum(["new", "like-new", "good", "worn", "for-repair"]).optional().describe("new, like-new, good, worn or for-repair"),
    seller: z.enum(["private", "business"]).optional().describe("private or business sellers only"),
    type: z.enum(["sale", "free", "wanted"]).optional().describe("for sale (sale), given away (free) or wanted to buy (wanted); all when left out"),
  }),
  uses: [searchListings],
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
  run: async (args, { call }) => {
    if (!args.query && !args.category) inputFailure("Give --query, --category or both.");
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    const vars: Record<string, string | undefined> = {
      q: args.query,
      location: args.region,
      price_from: args.minPrice?.toString(),
      price_to: args.maxPrice?.toString(),
      condition: args.condition && CONDITION[args.condition],
      dealer_segment: args.seller && SELLER[args.seller],
      trade_type: args.type && TYPE[args.type],
      // Relevance is the site's default: leave sort out then.
      sort: args.sort === "relevance" ? undefined : SORT[args.sort],
      page: args.page > 1 ? String(args.page) : undefined,
    };
    if (args.category) {
      const param = CATEGORY_PARAM[args.category[0] as keyof typeof CATEGORY_PARAM];
      if (!param || !/^\d(\.\d+)+$/.test(args.category)) inputFailure("--category takes an id as `category list` prints it, such as 0.78.");
      vars[param] = args.category;
    }
    if (args.region && !/^\d(\.\d+)+$/.test(args.region)) inputFailure("--region takes a location id such as 0.200001.");
    const r = await call(searchListings, vars);
    // An id the site does not know gives 0 hits silently; the answer's own trees name every id it knows.
    const tree = (name: string) => r.filters.find((f) => f.name === name)?.filter_items ?? [];
    if (args.category && !findNode(tree("category"), args.category)) inputFailure("No category with that --category id: run `category list`.");
    if (args.region && !findNode(tree("location"), args.region)) inputFailure("No location with that --region id: see the region list in SKILL.md.");
    const seen = new Set<string>();
    const listings = r.docs
      .filter((d) => !seen.has(d.id) && seen.add(d.id))
      .map((d) => {
        const flags = d.flags ?? [];
        return {
          id: d.id,
          url: d.canonical_url,
          title: d.heading.trim(),
          // A wanted ad ("Ønsker at købe") carries amount 0, which is no price: null, as `listing show` gives it.
          priceDKK: d.trade_type === "Ønsker at købe" ? null : (d.price?.amount ?? null),
          location: d.location || null,
          publishedAt: d.timestamp ? new Date(d.timestamp).toISOString() : null,
          imageUrl: d.image?.url ?? null,
          condition: null,
          sellerType: flags.includes("private") ? ("private" as const) : flags.includes("retailer") ? ("business" as const) : null,
          shipping: flags.includes("shipping_exists"),
        };
      })
      .filter((l) => l.title !== "");
    const { current, last } = r.metadata.paging;
    return { site: "dba", total: r.metadata.result_size.match_count, page: current, hasMore: current < last, listings };
  },
});
