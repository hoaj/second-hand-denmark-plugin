// From captures/category-list/api.vinted.dk-GET-svc-filters-faceted_categories.shape.json.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /svc-filters/faceted_categories",
  effect: "read",
  rest: {
    method: "GET",
    host: "api.vinted.dk",
    path: "/svc-filters/faceted_categories",
    query: (v) => ({ "attribute_ids[catalog]": v["attribute_ids[catalog]"] }),
  },
  // Without a catalog: the top level; with one: its children.
  variables: z.object({ "attribute_ids[catalog]": z.string().regex(/^\d+$/).optional() }),
  response: z.object({
    categories: z.array(
      z.object({ id: z.string().min(1) /* numeric string */, title: z.string().min(1), item_count: z.number().nullish() }),
    ),
  }),
});
