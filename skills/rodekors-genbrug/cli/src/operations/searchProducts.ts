// From captures/listing-search/GET-v3-search-omni.shape.json (+ listing-show, category-list): Clerk's omni search,
// the call rodekorsgenbrug.dk's search page makes. The page asks for `handle` only and renders each hit itself;
// the CLI asks for the attributes it prints. It leaves out the page's `visitor` and `labels`, which only feed the
// shop's own search statistics. Clerk indexes items in stock only: a sold item is no longer found.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const facet = z.array(z.object({ c: z.number(), v: z.string() }));

export default defineOperation({
  name: "GET /v3/search/omni",
  effect: "read",
  rest: {
    method: "GET",
    path: "/v3/search/omni",
    query: (v) => ({
      payload: JSON.stringify({
        key: v.key,
        query: v.query,
        searches: {
          products: {
            index: "products",
            attributes: v.attributes,
            limit: v.limit,
            offset: v.offset,
            ...(v.filter && { filter: v.filter }),
            ...(v.sort && { sort: v.sort }),
            ...(v.facets && { facets: v.facets }),
          },
        },
      }),
    }),
  },
  variables: z.object({
    key: z.string().min(1),
    query: z.string(),
    attributes: z.array(z.string()).min(1),
    limit: z.number().int().positive(),
    offset: z.number().int().min(0),
    filter: z.string().min(1).optional(),
    sort: z.string().min(1).optional(),
    facets: z.array(z.string()).optional(),
  }),
  response: z.object({
    results: z.object({
      products: z.object({
        result: z.array(
          z.object({
            id: z.number(),
            handle: z.string().min(1).optional(),
            name: z.string().optional(),
            price: z.number().optional(),
            url: z.string().optional(),
            image: z.string().nullable().optional(),
            images: z.array(z.string()).optional(),
            vendor: z.string().nullable().optional(),
            ny_stand: z.string().nullable().optional(),
            levering_eller_afhentning: z.string().nullable().optional(),
            created_at: z.number().nullable().optional(),
            stock: z.number().nullable().optional(),
            description: z.string().nullable().optional(),
            type: z.string().nullable().optional(),
            color: z.string().nullable().optional(),
            stoerrelse: z.union([z.string(), z.array(z.string())]).nullable().optional(),
          }),
        ),
        estimated_total_count: z.number(),
        facets: z.object({ categories: facet.optional() }).optional(),
      }),
    }),
  }),
  needs: {
    key: { from: "session", key: "clerkKey" },
    query: { value: "sofa" },
    attributes: { value: ["id", "handle", "name", "price", "url", "image", "vendor", "ny_stand", "levering_eller_afhentning", "created_at", "stock"] },
    limit: { value: 1 },
    offset: { value: 0 },
  },
});
