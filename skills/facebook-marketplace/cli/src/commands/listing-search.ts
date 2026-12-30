import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import { isCategory } from "../lib/categories";
import { DEFAULT_LOCATION, inDenmark, locationId } from "../lib/places";
import { isoFromSeconds, kroner, listingUrl } from "../lib/relay";

const SORT = { relevance: undefined, newest: "creation_time_descend", "price-asc": "price_ascend", "price-desc": "price_descend" } as const;
const CONDITION = { new: "new", "used-like-new": "used_like_new", "used-good": "used_good", "used-fair": "used_fair" } as const;

const kr = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search Facebook Marketplace near a Danish city by text, category, price, radius, condition and age; signed out it shows the first 24 results only (no page 2)",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given)"),
    category: z.string().optional().describe("a category id as `category list` prints it (furniture, bicycles, electronics)"),
    minPrice: kr.optional().describe("lowest price in whole kroner"),
    maxPrice: kr.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).default(1).describe("1-based page; signed out Facebook shows only page 1"),
    location: z.string().min(1).optional().describe("the city the search is centred on: a name from `location list` (default København) or a Facebook city-page id"),
    radius: z.coerce.number().int().min(1).max(500).optional().describe("search radius in km around --location (Facebook's default 65); Facebook does not hold to it strictly"),
    condition: z.enum(["new", "used-like-new", "used-good", "used-fair"]).optional().describe("new, used-like-new, used-good or used-fair"),
    daysSinceListed: z.coerce.number().int().min(1).max(30).optional().describe("only listings from the last n days"),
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
    if (args.category && !isCategory(args.category)) inputFailure(`No category ${JSON.stringify(args.category)}: run \`category list\` to see the ids.`);
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.page > 1) inputFailure("Facebook shows a signed-out visitor only the first 24 results of a search: there is no page 2. Narrow the search instead (--location, --radius, --min-price/--max-price, --sort newest, --days-since-listed).");
    const location = args.location === undefined ? DEFAULT_LOCATION.id : locationId(args.location);
    if (!location) inputFailure(`No location ${JSON.stringify(args.location)}: give a name from \`location list\` or a Facebook city-page id.`);
    const r = await call(searchListings, {
      location: location!,
      section: args.category ?? "search",
      query: args.query,
      minPrice: args.minPrice?.toString(),
      maxPrice: args.maxPrice?.toString(),
      sortBy: SORT[args.sort],
      radius: args.radius?.toString(),
      itemCondition: args.condition && CONDITION[args.condition],
      daysSinceListed: args.daysSinceListed?.toString(),
    });
    // An id that is no Danish city page: Facebook centres the search elsewhere (San Francisco) without saying so.
    if (!inDenmark(r.centre)) inputFailure(`--location ${JSON.stringify(args.location)} is no Danish city on Facebook: run \`location list\` to see the ones that work.`);
    const seen = new Set<string>();
    const listings = r.listings
      .filter((l) => !seen.has(l.id) && seen.add(l.id))
      .map((l) => ({
        id: l.id,
        url: listingUrl(l.id),
        title: l.marketplace_listing_title,
        priceDKK: kroner(l.listing_price?.amount, l.listing_price?.formatted_amount),
        location: l.location?.reverse_geocode?.city || null,
        publishedAt: isoFromSeconds(l.creation_time),
        imageUrl: l.primary_listing_photo?.image?.uri ?? null,
        condition: null, // only the listing's own page says (`listing show`)
        sellerType: null, // Facebook's search does not tell private sellers from businesses
        shipping: l.delivery_types ? l.delivery_types.some((t) => t.startsWith("SHIPPING")) : null,
      }));
    return { site: "facebook-marketplace", total: null, page: 1, hasMore: false, listings };
  },
});
