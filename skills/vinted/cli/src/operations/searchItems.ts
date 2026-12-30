// From captures/listing-search/api.vinted.dk-GET-svc-catalogue-items.shape.json.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /svc-catalogue/items",
  effect: "read",
  rest: {
    method: "GET",
    host: "api.vinted.dk",
    path: "/svc-catalogue/items",
    query: (v) => ({
      search_text: v.search_text,
      page: v.page,
      per_page: v.per_page,
      order: v.order,
      price_from: v.price_from,
      price_to: v.price_to,
      currency: v.currency,
      "attribute_ids[catalog]": v["attribute_ids[catalog]"],
      "attribute_ids[status]": v["attribute_ids[status]"],
      "attribute_ids[brand]": v["attribute_ids[brand]"],
    }),
  },
  variables: z.object({
    search_text: z.string().optional(),
    page: z.string().regex(/^\d+$/),
    per_page: z.string().regex(/^\d+$/),
    order: z.string().min(1),
    price_from: z.string().regex(/^\d+$/).optional(),
    price_to: z.string().regex(/^\d+$/).optional(),
    currency: z.string().min(1),
    "attribute_ids[catalog]": z.string().regex(/^\d+$/).optional(),
    "attribute_ids[status]": z.string().regex(/^\d+(,\d+)*$/).optional(),
    "attribute_ids[brand]": z.string().regex(/^\d+$/).optional(),
  }),
  response: z.object({
    items: z.array(
      z.object({
        id: z.number(),
        title: z.string(),
        url: z.string().min(1),
        price: z.object({ amount: z.string() /* numeric string */, currency_code: z.string() }).nullable(),
        // The listing's condition, brand and size, in the locale header's language.
        item_box: z.object({ accessibility_label: z.string().nullish() }).nullish(),
        photo: z.object({ url: z.string() }).nullable(),
        promoted: z.boolean().nullish(),
        // Only whether the seller is a business: never the login or id.
        user: z.object({ business: z.boolean().nullish() }).nullish(),
      }),
    ),
    pagination: z.object({ current_page: z.number(), total_entries: z.number(), total_pages: z.number() }),
  }),
  needs: {
    search_text: { value: "jakke" },
    page: { value: "1" },
    per_page: { value: "2" },
    order: { value: "relevance" },
    currency: { value: "DKK" },
  },
});
