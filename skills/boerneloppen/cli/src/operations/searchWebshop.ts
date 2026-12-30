// From captures/listing-search/GET-webshop.shape.json and captures/category-list/GET-webshop.shape.json:
// the server-rendered webshop page carries the product grid and the category filter.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listingFields, listingResponse } from "../lib/webshop";

export const listingQuery = (v: { query?: string; store?: string; size?: string; sort?: string; page?: string }) => ({
  query: v.query,
  boerneloppen_theme_store_id: v.store,
  size: v.size,
  sort: v.sort,
  page: v.page,
});

export const listingVariables = {
  query: z.string().optional(),
  store: z.string().regex(/^\d+$/).optional(),
  size: z.string().regex(/^\d+$/).optional(),
  sort: z.string().optional(),
  page: z.string().regex(/^\d+$/).optional(),
};

export default defineOperation({
  name: "GET /webshop",
  effect: "read",
  rest: { method: "GET", path: "/webshop", query: listingQuery },
  html: { fields: listingFields },
  variables: z.object(listingVariables),
  response: listingResponse,
});
