import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import { allModelValues, modelsOf, optionValues, parseCategory, unknownValue } from "../lib/filters";

const SORT = { newest: { sortBy: "date", sortOrder: "desc" }, "price-asc": { sortBy: "price", sortOrder: "asc" }, "price-desc": { sortBy: "price", sortOrder: "desc" } } as const;
const SELLER = { private: "Private", business: "Dealer" } as const;
const FUEL = {
  electric: "Electric",
  petrol: "Benzin",
  diesel: "Diesel",
  "hybrid-petrol": "ElectricAndBenzin",
  "hybrid-diesel": "ElectricAndDiesel",
  "plugin-petrol": "ElectricAndBenzinPlugin",
  "plugin-diesel": "ElectricAndDieselPlugin",
} as const;
const PAGE_SIZE = 30;

const whole = z.coerce.number().int().nonnegative();
type Selected = { value?: Record<string, string | number>; values?: unknown[] };

export default defineCommand({
  name: "listing search",
  summary: "Search Bilbasen's used cars, vans, buses, trucks and campers by text, type, make, model, price, year, km, fuel, region or distance and seller; 30 listings a page, private sellers unless --seller says otherwise",
  args: z.object({
    query: z.string().min(1).optional().describe("free text, as Bilbasen's search box takes it"),
    category: z.string().min(1).optional().describe("a category id as `category list` prints it: a vehicle type (Car, Van, Autocamper), a make (Car/VW) or a model (Car/VW/Golf VII); Car when left out"),
    minPrice: whole.optional().describe("lowest cash price in whole kroner"),
    maxPrice: whole.optional().describe("highest cash price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).default(1).describe("1-based page of 30 listings"),
    make: z.string().min(1).optional().describe("a make as `category list --parent <type>` prints it after the type (VW, Mercedes)"),
    model: z.string().min(1).optional().describe("a model of --make as `category list --parent <type>/<make>` prints it (Golf VII, or a series: ms-Golf-Serie)"),
    minYear: z.coerce.number().int().min(1900).optional().describe("earliest year of first registration"),
    maxYear: z.coerce.number().int().min(1900).optional().describe("latest year of first registration"),
    maxKm: whole.optional().describe("most kilometres driven"),
    fuel: z.enum(["electric", "petrol", "diesel", "hybrid-petrol", "hybrid-diesel", "plugin-petrol", "plugin-diesel"]).optional().describe("electric, petrol, diesel, hybrid-petrol, hybrid-diesel, plugin-petrol or plugin-diesel"),
    region: z.string().min(1).optional().describe("the seller's region: københavn, nordsjælland, syd-vestsjælland, lolland-falster, bornholm, fyn, syd-sønderjylland, vestjylland, østjylland or nordjylland"),
    zipcode: z.string().regex(/^\d{4}$/).optional().describe("a Danish postcode to search around; needs --distance"),
    distance: z.coerce.number().int().min(1).max(999).optional().describe("kilometres from --zipcode"),
    seller: z.enum(["private", "business", "all"]).default("private").describe("private (default), business (dealers) or all"),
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
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.minYear !== undefined && args.maxYear !== undefined && args.minYear > args.maxYear) inputFailure("--min-year is above --max-year.");
    if ((args.zipcode === undefined) !== (args.distance === undefined)) inputFailure("--zipcode and --distance go together.");
    const c = args.category ? parseCategory(args.category) : { category: "Car" };
    if (args.make && c.make && args.make !== c.make) inputFailure("--make differs from the make in --category: give one of them.");
    if (args.model && c.model && args.model !== c.model) inputFailure("--model differs from the model in --category: give one of them.");
    const make = c.make ?? args.make;
    const model = c.model ?? args.model;
    if (model && !make) inputFailure("--model needs --make (or a --category with the make).");

    const f: Record<string, Selected> = { Category: { value: { value: c.category } }, Ownership: { value: { value: "Retail" } } };
    if (args.query) f.FreeText = { value: { textValue: args.query } };
    if (make) f.Make = { values: [{ value: make }] };
    if (make && model) f.Model = { values: [{ parent: { key: "Make", value: make }, values: [model] }] };
    const range = (from?: number, to?: number) => ({ value: { ...(from !== undefined && { fromValue: from }), ...(to !== undefined && { toValue: to }) } });
    if (args.minPrice !== undefined || args.maxPrice !== undefined) f.PriceRange = range(args.minPrice, args.maxPrice);
    if (args.minYear !== undefined || args.maxYear !== undefined) f.FirstRegistration = range(args.minYear, args.maxYear);
    if (args.maxKm !== undefined) f.Mileage = range(undefined, args.maxKm);
    if (args.fuel) f.FuelType = { values: [{ value: FUEL[args.fuel] }] };
    if (args.region) f.Region = { value: { value: args.region } };
    if (args.zipcode) {
      f.ZipCode = { value: { numericValue: Number(args.zipcode) } };
      f.DistanceToSeller = { value: { numericValue: args.distance! } };
    }
    if (args.seller !== "all") f.SellerTypes = { values: [{ value: SELLER[args.seller] }] };

    if (args.zipcode) {
      // Bilbasen drops a postcode it does not know and searches all of Denmark, echoing the postcode back as selected.
      // All cars within 1 km of a postcode it knows are always fewer than all cars in Denmark; with one it drops, the
      // same.
      const hits = (extra: Record<string, Selected>) =>
        call(searchListings, { page: 1, pageSize: 1, selectedFilters: { Category: { value: { value: "Car" } }, ...extra } }).then((p) => p.hits);
      const [near, all] = await Promise.all([hits({ ZipCode: f.ZipCode!, DistanceToSeller: { value: { numericValue: 1 } } }), hits({})]);
      if (near === all) inputFailure(`Bilbasen does not know postcode ${args.zipcode}: give a Danish postcode it knows, or use --region.`);
    }

    const r = await call(searchListings, {
      page: args.page,
      pageSize: PAGE_SIZE,
      selectedFilters: f,
      // Relevance is the site's default: leave the sort out then.
      selectedSorting: args.sort === "relevance" ? undefined : SORT[args.sort],
    });

    // A value the site does not know is ignored or falls back silently: the answer's own lists name every value it knows.
    const types = optionValues(r.filterOptions, "Category").map((t) => t.value);
    if (!types.includes(c.category) || r.searchRequest.selectedFilters.Category.value.value !== c.category)
      inputFailure(unknownValue("vehicle type", c.category, types, "run `category list` for the types."));
    const makes = optionValues(r.filterOptions, "Make").map((m) => m.value);
    if (make && !makes.includes(make)) inputFailure(unknownValue("make", make, makes, `run \`category list --parent ${c.category}\` for the makes.`));
    const models = make ? allModelValues(modelsOf(r.filterOptions, make)) : [];
    if (make && model && !models.includes(model)) inputFailure(unknownValue("model", model, models, `run \`category list --parent ${c.category}/${make}\` for the models.`));
    const regions = optionValues(r.filterOptions, "Region").map((o) => o.value);
    if (args.region && !regions.includes(args.region)) inputFailure(unknownValue("region", args.region, regions, `use one of ${regions.join(", ")}.`));

    const listings = r.listings
      // Denmark only: Bilbasen gives a listing a region only for a Danish postcode it knows; one without (a
      // postcode it does not place) is left out, since nothing then shows the seller is in Denmark.
      .filter((l) => !!l.location?.region)
      .map((l) => ({
        id: String(l.externalId),
        url: l.uri,
        title: [l.make, l.model, l.variant].filter(Boolean).join(" ").trim(),
        // No cash price (leasing, "ring for pris") is no price: null, never 0.
        priceDKK: l.price?.price ? Math.round(l.price.price) : null,
        location: l.location?.city || null,
        publishedAt: null,
        imageUrl: l.media[0]?.url ?? null,
        condition: null,
        sellerType: l.sellerType === "Privat" ? ("private" as const) : l.sellerType === "Forhandler" ? ("business" as const) : null,
        shipping: null,
      }))
      // The seller filter decides; a listing it let through that says otherwise (or nothing) is left out.
      .filter((l) => args.seller === "all" || l.sellerType === args.seller);
    return { site: "bilbasen", total: r.hits, page: args.page, hasMore: r.pagination.next !== undefined, listings };
  },
});
