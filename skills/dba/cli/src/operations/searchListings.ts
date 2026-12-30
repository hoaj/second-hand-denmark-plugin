// From captures/listing-search/GET-recommerce-forsale-search-api-search-SEARCH_ID_BAP_COMMON.shape.json (also in
// captures/category-list/). The Capture saw q and sort; the filter parameters are the ones the search page puts in its
// URL, checked against the answer's metadata.selected_filters.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

// One node of a filter tree (category → sub_category → product_category, region → town).
const leaf = z.object({ name: z.string(), value: z.string().min(1), display_name: z.string().min(1), hits: z.number().optional() });
const mid = leaf.extend({ filter_items: z.array(leaf).optional() });
const top = leaf.extend({ filter_items: z.array(mid).optional() });

export default defineOperation({
  name: "GET /recommerce/forsale/search/api/search/SEARCH_ID_BAP_COMMON",
  effect: "read",
  rest: {
    method: "GET",
    path: "/recommerce/forsale/search/api/search/SEARCH_ID_BAP_COMMON",
    query: (v) => ({
      q: v.q,
      category: v.category,
      sub_category: v.sub_category,
      product_category: v.product_category,
      location: v.location,
      price_from: v.price_from,
      price_to: v.price_to,
      condition: v.condition,
      dealer_segment: v.dealer_segment,
      trade_type: v.trade_type,
      sort: v.sort,
      page: v.page,
    }),
  },
  variables: z.object({
    q: z.string().optional(),
    category: z.string().optional(),
    sub_category: z.string().optional(),
    product_category: z.string().optional(),
    // A region or town id; `listing search` sends DBA's twelve Danish regions when none is named.
    location: z.array(z.string()).optional(),
    price_from: z.string().optional(),
    price_to: z.string().optional(),
    condition: z.string().optional(),
    dealer_segment: z.string().optional(),
    trade_type: z.string().optional(),
    sort: z.string().optional(),
    page: z.string().optional(),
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
        flags: z.array(z.string()).optional(),
        trade_type: z.string().optional(),
      }),
    ),
    filters: z.array(z.object({ name: z.string(), filter_items: z.array(top).optional() })),
    metadata: z.object({
      result_size: z.object({ match_count: z.number() }),
      paging: z.object({ current: z.number(), last: z.number() }),
    }),
  }),
  needs: { q: { value: "sofa" } },
});
