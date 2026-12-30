// From captures/category-list/GET-v2-search-categories.shape.json: Clerk's category search with an empty query,
// which lists every Shopify collection Clerk knows (flat: no parent or children).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /v2/search/categories",
  effect: "read",
  rest: {
    method: "GET",
    path: "/v2/search/categories",
    query: (v) => ({ key: v.key, query: v.query, limit: v.limit, attributes: v.attributes }),
  },
  variables: z.object({
    key: z.string().min(1),
    query: z.string(),
    limit: z.string(),
    attributes: z.string(),
  }),
  response: z.object({
    categories: z.array(
      z.object({
        id: z.number(),
        name: z.string(),
        parent: z.number().nullable().optional(),
        url: z.string().nullable().optional(),
      }),
    ),
  }),
  needs: {
    key: { from: "session", key: "clerkKey" },
    query: { value: "" },
    limit: { value: "500" },
    attributes: { value: JSON.stringify(["id", "name", "parent", "url"]) },
  },
});
