import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import FilterLocationByAreaListItem from "../operations/FilterLocationByAreaListItem";
import GeoLocationSuggestion from "../operations/GeoLocationSuggestion";
import SearchPageSearch from "../operations/SearchPageSearch";
import { AREA_QUERY, SITE, absolute, areas, categoryPath, condition, kroner, shipping, title } from "../lib/guloggratis";

const SORT = { relevance: "Relevancy", newest: "LastCreated", "price-asc": "Cheapest", "price-desc": "MostExpensive" } as const;
const PER_PAGE = 60; // what the site's own search page asks for
const LAST_PAGE = 100; // the API answers no page after it (6000 listings)

export default defineCommand({
  name: "listing search",
  summary: "Search listings across Denmark by words and/or category, with price, area, postcode, distance, seller type and sort; 60 a page, paid placements left out",
  args: z.object({
    query: z.string().min(1).optional().describe("free text, e.g. sofa (optional when --category is given)"),
    category: z.string().min(1).optional().describe("a category id as `category list` prints it, e.g. sport-og-fritid/cykling"),
    minPrice: z.number().int().min(0).optional().describe("lowest price in whole kroner"),
    maxPrice: z.number().int().min(0).optional().describe("highest price in whole kroner; 0 finds only free items"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).optional().describe("relevance (default), newest, price-asc or price-desc"),
    page: z.number().int().positive().max(LAST_PAGE, `the site shows no page after ${LAST_PAGE}`).optional().describe(`page number, 1-based (default 1); the site shows at most ${LAST_PAGE} pages`),
    region: z
      .string()
      .regex(/^[a-z0-9-]+(,[a-z0-9-]+)*$/, "area slugs, comma-separated")
      .optional()
      .describe("area ids as `region list` prints them, comma-separated: regions such as hovedstanden, koebnhavnogomegn, fyn, oestjylland, or towns such as koebenhavn, odense, aarhus"),
    zipcode: z.string().regex(/^\d{4}$/, "a four-digit Danish postcode").optional().describe("only listings in this postcode, e.g. 5000"),
    address: z.string().min(1).optional().describe("with --distance: a street address to measure from, e.g. \"Kongensgade 1, 5000 Odense\""),
    distance: z.number().int("a whole number of km").positive().optional().describe("with --address: radius in whole km"),
    seller: z.enum(["private", "business"]).optional().describe("private or business sellers only"),
  }),
  uses: [FilterLocationByAreaListItem, GeoLocationSuggestion, SearchPageSearch],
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
  run: async (a, { call }) => {
    if (!a.query && !a.category) inputFailure("Give --query, --category or both.");
    if (a.minPrice !== undefined && a.maxPrice !== undefined && a.minPrice > a.maxPrice) inputFailure("--min-price is above --max-price.");
    if (!a.address !== !a.distance) inputFailure("--address and --distance go together.");
    const category = a.category === undefined ? undefined : categoryPath(a.category);
    if (category === null) inputFailure("--category takes an id as `category list` prints it, e.g. sport-og-fritid/cykling.");
    const area = a.region?.split(",");
    if (area) {
      const known = new Set(areas((await call(FilterLocationByAreaListItem, AREA_QUERY)).data.filterAreasGrouped).map((x) => x.id));
      const unknown = area.filter((x) => !known.has(x));
      if (unknown.length) inputFailure(`No area ${unknown.join(", ")}: --region takes ids as \`region list\` prints them; run it to see them all.`);
    }
    let point: { latitude: number; longitude: number } | undefined;
    if (a.address) {
      const hit = (await call(GeoLocationSuggestion, { filter: { address: a.address } })).data.getLocationSuggestion[0];
      if (!hit) inputFailure(`Gul og Gratis found no address for "${a.address}": give a street, a number and a postcode, e.g. "Kongensgade 1, 5000 Odense".`);
      point = { latitude: hit.latitude, longitude: hit.longitude };
    }
    const page = a.page ?? 1;
    const r = await call(SearchPageSearch, {
      filters: {
        term: a.query,
        category,
        // The API drops priceTo 0 unless priceFrom is sent too, so --max-price 0 alone would find everything.
        priceFrom: a.minPrice ?? (a.maxPrice !== undefined ? 0 : undefined),
        priceTo: a.maxPrice,
        area,
        zipcode: a.zipcode,
        ...(point && { ...point, distance: a.distance }),
        userType: a.seller === "private" ? "Private" : a.seller === "business" ? "Business" : undefined,
        sorting: SORT[a.sort ?? "relevance"],
        weapons: true, // as the site's own search sends it
        categoryFields: [],
      },
      pagination: { perPage: PER_PAGE, page },
    });
    const s = r.data.search;
    if (category && !s.category) inputFailure(`No category ${a.category}: run \`category list\` to see the ids.`);
    const seen = new Set<string>();
    const listings = s.listings
      .filter((l) => !seen.has(l.id) && seen.add(l.id))
      .map((l) => ({
        id: l.id,
        url: absolute(l.url),
        title: title(l.title, l.listingFields),
        priceDKK: kroner(l.price?.raw),
        location: [l.zipcode, l.city].filter(Boolean).join(" ") || null,
        publishedAt: l.createdAt,
        imageUrl: l.images?.find((i) => i.url)?.url ?? null,
        condition: condition(l.listingFields),
        sellerType: l.user?.isBusiness == null ? null : l.user.isBusiness ? ("business" as const) : ("private" as const),
        shipping: shipping(l.listingFields, l.isTransactionEnabled),
      }));
    return { site: SITE, total: s.pagination.total, page, hasMore: s.pagination.hasNext && page < LAST_PAGE, listings };
  },
});
