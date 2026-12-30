// From captures/listing-search/POST-1-indexes-id-queries.shape.json + captures/category-list/POST-1-indexes-id-queries.shape.json.
// Algolia's multi-query search: a POST that only reads. The key goes in headers (bootstrap); the site sends it in the query string.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { BASE_FILTER, INDEX, item, QUIET } from "../lib/sellpy";

export default defineOperation({
  name: "POST /1/indexes/*/queries",
  effect: "read",
  rest: { method: "POST", path: "/1/indexes/*/queries", body: (v) => ({ requests: v.requests }) },
  variables: z.object({
    requests: z
      .array(
        z.object({
          indexName: z.string().min(1),
          query: z.string(),
          page: z.number().int().nonnegative(),
          hitsPerPage: z.number().int().min(0).max(1000),
          filters: z.string().optional(),
          facetFilters: z.array(z.array(z.string())).optional(),
          numericFilters: z.array(z.string()).optional(),
          facets: z.array(z.string()).optional(),
          maxValuesPerFacet: z.number().int().positive().optional(),
          attributesToRetrieve: z.array(z.string()).optional(),
          attributesToHighlight: z.array(z.string()).optional(),
          attributesToSnippet: z.array(z.string()).optional(),
          analytics: z.boolean().optional(),
          clickAnalytics: z.boolean().optional(),
        }),
      )
      .min(1),
  }),
  response: z.object({
    results: z
      .array(
        z.object({
          hits: z.array(item),
          nbHits: z.number(),
          page: z.number(),
          nbPages: z.number(),
          // Facet name → value → count; keys are data (category paths), so records.
          facets: z.record(z.string(), z.record(z.string(), z.number())).optional(),
        }),
      )
      .min(1),
  }),
  needs: {
    requests: { value: [{ indexName: INDEX.newest, query: "", page: 0, hitsPerPage: 1, filters: BASE_FILTER, facets: ["categories.lvl0"], ...QUIET }] },
  },
});
