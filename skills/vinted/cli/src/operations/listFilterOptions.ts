// From captures/listing-search/api.vinted.dk-GET-svc-filters-filters-facets.shape.json.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /svc-filters/filters/facets",
  effect: "read",
  rest: {
    method: "GET",
    host: "api.vinted.dk",
    path: "/svc-filters/filters/facets",
    query: (v) => ({ filter_code: v.filter_code, search_text: v.search_text, "attribute_ids[catalog]": v["attribute_ids[catalog]"] }),
  },
  variables: z.object({
    filter_code: z.string().min(1),
    search_text: z.string().optional(),
    "attribute_ids[catalog]": z.string().regex(/^\d+$/).optional(),
  }),
  // The options a search's filter offers (brands for filter_code "brand"), the most common first.
  response: z.object({ options: z.array(z.object({ id: z.string().min(1) /* numeric string */, title: z.string() })) }),
  needs: { filter_code: { value: "brand" }, search_text: { value: "jakke" } },
});
