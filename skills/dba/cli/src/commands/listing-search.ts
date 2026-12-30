import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import searchVehicles from "../operations/searchVehicles";
import { findNode, type Node } from "../lib/tree";
import { DANISH_REGIONS, VEHICLES } from "../lib/vehicles";

const SORT = { relevance: "RELEVANCE", newest: "PUBLISHED_DESC", "price-asc": "PRICE_ASC", "price-desc": "PRICE_DESC" } as const;
const CONDITION = { new: "1", "like-new": "2", good: "3", worn: "4", "for-repair": "5" } as const;
const SELLER = { private: "1", business: "3" } as const;
const TYPE = { sale: "1", free: "2", wanted: "3" } as const;
// A category id's first digit is its level, and the level names the query parameter.
const CATEGORY_PARAM = { "0": "category", "1": "sub_category", "2": "product_category" } as const;
// --fuel → the fuel filter's display names it covers ("Hybrid benzin" and "Hybrid diesel" for hybrid).
const FUEL = { petrol: /^Benzin$/i, diesel: /^Diesel$/i, electric: /^El$/i, hybrid: /^Hybrid/i, "plug-in-hybrid": /^Plug-in/i } as const;

const kroner = z.coerce.number().int().nonnegative();
const year = z.coerce.number().int().min(1900).max(2100);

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
  // Vehicles only (a mobility: category); null for the marketplace.
  vehicle: z
    .object({ make: z.string().nullable(), model: z.string().nullable(), year: z.number().nullable(), mileageKm: z.number().nullable(), fuel: z.string().nullable() })
    .nullable(),
});
type Listing = z.infer<typeof listing>;

/** "Privat" / "Forhandler" (vehicles) → the shared sellerType. */
const segment = (s: string | undefined) => (s === "Privat" ? ("private" as const) : s === "Forhandler" ? ("business" as const) : null);

export default defineCommand({
  name: "listing search",
  summary:
    "Search DBA's marketplace, or its vehicles with a mobility: category, by text, category, price, region, seller and more; private sellers by default, listings in Denmark only; about 50 listings a page",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given)"),
    category: z
      .string()
      .optional()
      .describe("a category id as `category list` prints it: marketplace 0.78, 1.78.7756, 2.78.7756.8374; vehicles mobility:car, mobility:van, mobility:mc, mobility:boat, ..."),
    minPrice: kroner.optional().describe("lowest price in whole kroner"),
    maxPrice: kroner.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).max(50).default(1).describe("1-based page; DBA stops at page 50"),
    region: z.string().optional().describe("a location id: a region (0.200001 København og omegn, 0.200006 Østjylland; SKILL.md lists them) or a town (1.200001.<n>)"),
    condition: z.enum(["new", "like-new", "good", "worn", "for-repair"]).optional().describe("marketplace only: new, like-new, good, worn or for-repair"),
    seller: z.enum(["private", "business", "all"]).default("private").describe("private (default), business or all sellers"),
    type: z.enum(["sale", "free", "wanted"]).optional().describe("marketplace only: for sale (sale), given away (free) or wanted to buy (wanted); all when left out"),
    make: z.string().min(1).optional().describe("vehicles only: the make by name, as DBA writes it (Audi, VW, Honda, Bavaria)"),
    minYear: year.optional().describe("vehicles only: oldest model year"),
    maxYear: year.optional().describe("vehicles only: newest model year"),
    maxKm: z.coerce.number().int().positive().optional().describe("vehicles only: most kilometres driven (cars, motorcycles, scooters, ATVs, motorhomes)"),
    fuel: z.enum(["petrol", "diesel", "electric", "hybrid", "plug-in-hybrid"]).optional().describe("vehicles only: petrol, diesel, electric, hybrid or plug-in-hybrid"),
  }),
  uses: [searchListings, searchVehicles],
  output: z.object({
    site: z.string().min(1),
    total: z.number().nullable(),
    page: z.number().positive(),
    hasMore: z.boolean(),
    listings: z.array(listing),
  }),
  run: async (args, { call }) => {
    if (!args.query && !args.category) inputFailure("Give --query, --category or both.");
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.region && !/^\d(\.\d+)+$/.test(args.region)) inputFailure("--region takes a location id such as 0.200001.");
    // No region named: ask for DBA's twelve Danish regions (Færøerne and Grønland among them), so a listing DBA
    // places in no Danish region never comes out.
    const location = args.region ? [args.region] : DANISH_REGIONS;
    let listings: Listing[];
    let total: number;
    let paging: { current: number; last: number };
    if (args.category?.startsWith("mobility:")) {
      const vehicle = VEHICLES.find((v) => v.id === args.category);
      if (!vehicle) inputFailure("No vehicle category with that --category id: run `category list`.");
      if (args.condition || args.type) inputFailure("--condition and --type are for the marketplace; vehicle categories have no such filter.");
      if (args.minYear !== undefined && args.maxYear !== undefined && args.minYear > args.maxYear) inputFailure("--min-year is above --max-year.");
      const vars: z.input<typeof searchVehicles.variables> = {
        searchKey: vehicle.searchKey,
        q: args.query,
        location,
        price_from: args.minPrice?.toString(),
        price_to: args.maxPrice?.toString(),
        year_from: args.minYear?.toString(),
        year_to: args.maxYear?.toString(),
        mileage_to: args.maxKm?.toString(),
        sort: SORT[args.sort],
        page: args.page > 1 ? String(args.page) : undefined,
      };
      if (args.seller !== "all") vars[vehicle.seller.param] = vehicle.seller[args.seller];
      if (vehicle.inDenmark) vars[vehicle.inDenmark.param] = vehicle.inDenmark.value;
      if (vehicle.registrationClass) vars.registration_class = vehicle.registrationClass;
      if (args.make || args.fuel) {
        // Makes and fuels are ids the answer's own filter trees name: ask for one listing of the type to read them.
        const all = await call(searchVehicles, { searchKey: vehicle.searchKey, rows: "1" });
        const tree = (name: string) => all.filters.find((f) => f.name === name);
        if (args.make) {
          const makes = tree(vehicle.makeParam);
          if (!makes) inputFailure(`--make does not apply to ${vehicle.name} on DBA.`);
          const make = makes.filter_items?.find((m) => m.display_name.toLowerCase() === args.make!.toLowerCase());
          if (!make) inputFailure(`DBA has no ${vehicle.name.toLowerCase()} of make "${args.make}" right now; give the make as DBA writes it (Audi, VW, Mercedes).`);
          vars[vehicle.makeParam] = [make.value];
        }
        if (args.fuel) {
          const fuels = tree("fuel") ?? tree("engine_fuel");
          if (!fuels) inputFailure(`--fuel does not apply to ${vehicle.name} on DBA.`);
          const values = (fuels.filter_items ?? []).filter((f) => FUEL[args.fuel!].test(f.display_name)).map((f) => f.value);
          if (values.length === 0) inputFailure(`DBA has no ${vehicle.name.toLowerCase()} with --fuel ${args.fuel} right now.`);
          vars[fuels.name as "fuel" | "engine_fuel"] = values;
        }
      }
      const r = await call(searchVehicles, vars);
      const has = (name: string) => r.filters.some((f) => f.name === name);
      if (args.maxKm !== undefined && !has("mileage")) inputFailure(`--max-km does not apply to ${vehicle.name} on DBA.`);
      if ((args.minYear !== undefined || args.maxYear !== undefined) && !has("year")) inputFailure(`--min-year and --max-year do not apply to ${vehicle.name} on DBA.`);
      if (args.region && !findNode(r.filters.find((f) => f.name === "location")?.filter_items ?? [], args.region)) inputFailure("No location with that --region id: see the region list in SKILL.md.");
      listings = r.docs.map((d) => ({
        id: d.id,
        url: d.canonical_url,
        title: d.heading.trim(),
        priceDKK: d.price?.amount ?? null,
        location: d.location || null,
        publishedAt: d.timestamp ? new Date(d.timestamp).toISOString() : null,
        imageUrl: d.image?.url ?? null,
        condition: null,
        sellerType: segment(d.dealer_segment),
        shipping: null,
        // A year of 0 is one the seller left out.
        vehicle: { make: d.make || null, model: d.model || null, year: d.year || null, mileageKm: d.mileage ?? null, fuel: d.fuel || null },
      }));
      total = r.metadata.result_size.match_count;
      paging = r.metadata.paging;
    } else {
      if (args.make || args.minYear !== undefined || args.maxYear !== undefined || args.maxKm !== undefined || args.fuel)
        inputFailure("--make, --min-year, --max-year, --max-km and --fuel take a vehicle category (--category mobility:car, ...): run `category list`.");
      const vars: z.input<typeof searchListings.variables> = {
        q: args.query,
        location,
        price_from: args.minPrice?.toString(),
        price_to: args.maxPrice?.toString(),
        condition: args.condition && CONDITION[args.condition],
        dealer_segment: args.seller === "all" ? undefined : SELLER[args.seller],
        trade_type: args.type && TYPE[args.type],
        // Relevance is the site's default: leave sort out then.
        sort: args.sort === "relevance" ? undefined : SORT[args.sort],
        page: args.page > 1 ? String(args.page) : undefined,
      };
      if (args.category) {
        const param = CATEGORY_PARAM[args.category[0] as keyof typeof CATEGORY_PARAM];
        if (!param || !/^\d(\.\d+)+$/.test(args.category)) inputFailure("--category takes an id as `category list` prints it, such as 0.78 or mobility:car.");
        vars[param] = args.category;
      }
      const r = await call(searchListings, vars);
      // An id the site does not know gives 0 hits silently; the answer's own trees name every id it knows.
      const tree = (name: string): Node[] => r.filters.find((f) => f.name === name)?.filter_items ?? [];
      if (args.category && !findNode(tree("category"), args.category)) inputFailure("No category with that --category id: run `category list`.");
      if (args.region && !findNode(tree("location"), args.region)) inputFailure("No location with that --region id: see the region list in SKILL.md.");
      const seen = new Set<string>();
      listings = r.docs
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
            vehicle: null,
          };
        });
      total = r.metadata.result_size.match_count;
      paging = r.metadata.paging;
    }
    // The seller filter is the site's: a listing it let through that is not of the asked-for seller type (or does not
    // say) is still left out.
    const shown = listings.filter((l) => l.title !== "" && (args.seller === "all" || l.sellerType === args.seller));
    return { site: "dba", total, page: paging.current, hasMore: paging.current < paging.last, listings: shown };
  },
});
