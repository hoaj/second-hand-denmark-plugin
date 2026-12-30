// From captures/vehicle-search/GET-mobility-search-api-search-SEARCH_ID_CAR_USED.shape.json: DBA's vehicle section
// (/mobility) asks the same search API as the marketplace, one search key per vehicle type (SEARCH_ID_CAR_USED,
// SEARCH_ID_BOAT_USED, ...: lib/vehicles.ts). The Capture saw q and rows; the filter parameters are the ones the
// search pages put in their URLs, checked against the answer's metadata.selected_filters. The answer also carries
// each vehicle's registration and chassis numbers and the dealer's name and id: never read.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

// One node of a filter tree (region → town, make → model).
const leaf = z.object({ name: z.string(), value: z.string().min(1), display_name: z.string().min(1), hits: z.number().optional() });
const mid = leaf.extend({ filter_items: z.array(leaf).optional() });
const top = leaf.extend({ filter_items: z.array(mid).optional() });
const list = z.array(z.string()).optional();

export default defineOperation({
  name: "GET /mobility/search/api/search/:searchKey",
  effect: "read",
  rest: {
    method: "GET",
    path: "/mobility/search/api/search/:searchKey",
    query: (v) => ({
      q: v.q,
      location: v.location,
      price_from: v.price_from,
      price_to: v.price_to,
      year_from: v.year_from,
      year_to: v.year_to,
      mileage_to: v.mileage_to,
      make: v.make,
      variant: v.variant,
      fuel: v.fuel,
      engine_fuel: v.engine_fuel,
      dealer_segment: v.dealer_segment,
      caravan_dealer_segment: v.caravan_dealer_segment,
      motor_ad_location: v.motor_ad_location,
      registration_class: v.registration_class,
      sort: v.sort,
      page: v.page,
      rows: v.rows,
    }),
  },
  variables: z.object({
    searchKey: z.string().regex(/^SEARCH_ID_[A-Z_]+$/),
    q: z.string().optional(),
    location: list,
    price_from: z.string().optional(),
    price_to: z.string().optional(),
    year_from: z.string().optional(),
    year_to: z.string().optional(),
    mileage_to: z.string().optional(),
    make: list,
    variant: list,
    fuel: list,
    engine_fuel: list,
    dealer_segment: z.string().optional(),
    caravan_dealer_segment: z.string().optional(),
    motor_ad_location: z.string().optional(),
    registration_class: list,
    sort: z.string().optional(),
    page: z.string().optional(),
    rows: z.string().optional(),
  }),
  response: z.object({
    docs: z.array(
      z.object({
        id: z.string().min(1) /* numeric string */,
        heading: z.string(),
        location: z.string().optional(),
        image: z.object({ url: z.string() }).optional(),
        timestamp: z.number().optional(),
        price: z.object({ amount: z.number().nullable().optional() }).optional(),
        canonical_url: z.string().min(1),
        // "Privat" or "Forhandler".
        dealer_segment: z.string().optional(),
        make: z.string().optional(),
        model: z.string().optional(),
        // 0 when the seller left it out.
        year: z.number().optional(),
        mileage: z.number().optional(),
        fuel: z.string().optional(),
      }),
    ),
    filters: z.array(z.object({ name: z.string(), filter_items: z.array(top).optional() })),
    metadata: z.object({
      result_size: z.object({ match_count: z.number() }),
      paging: z.object({ current: z.number(), last: z.number() }),
    }),
  }),
  needs: { searchKey: { value: "SEARCH_ID_CAR_USED" }, rows: { value: "1" } },
});
