// From captures/listing-search/POST-api-search-by-request.shape.json (POST /api/search/by-request).
// Bilbasen's search: a POST that only reads, the call its results page makes when a filter or the sort changes.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

// A selected range's entry ({ fromValue, toValue }) has neither name nor value; lib/filters.ts reads only those with both.
const option = z.object({ name: z.string().optional(), value: z.string().optional() });
// A model series ("Golf-Serie", value "ms-Golf-Serie") holds its models one level down.
const model = option.extend({ optionValues: z.array(option).optional() });
const filter = z.object({
  key: z.string().optional(),
  optionValues: z.array(option).optional(),
  // The Model filter: one entry per selected make, with that make's models.
  dependantOptionValues: z.array(z.object({ parentValue: z.string(), optionValues: z.array(model) })).optional(),
});
// Filters come in groups up to four deep (MoreGroup > SellerDistanceGroup > RegionGroup > Region).
const nest = <T extends z.ZodTypeAny>(inner: T) => filter.extend({ filterOptions: z.array(inner).optional() });
const filters = z.array(nest(nest(nest(filter))));

export type FilterTree = z.infer<typeof filters>;

export default defineOperation({
  name: "POST /api/search/by-request",
  effect: "read",
  rest: {
    method: "POST",
    path: "/api/search/by-request",
    body: (v) => ({ page: v.page, pageSize: v.pageSize, selectedFilters: v.selectedFilters, selectedSorting: v.selectedSorting }),
  },
  variables: z.object({
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
    // Keyed by Bilbasen's filter names: { value: { value | textValue | numericValue | fromValue, toValue } } or { values: [...] }.
    selectedFilters: z.record(z.string(), z.object({ value: z.record(z.string(), z.union([z.string(), z.number()])).optional(), values: z.array(z.unknown()).optional() })),
    selectedSorting: z.object({ sortBy: z.string(), sortOrder: z.string() }).optional(),
  }),
  response: z.object({
    listings: z.array(
      z.object({
        externalId: z.number(),
        uri: z.string(),
        media: z.array(z.object({ url: z.string() })),
        // A listing without a cash price (leasing, "ring for pris") may lack it.
        price: z.object({ price: z.number().nullable().optional() }).nullable().optional(),
        make: z.string(),
        model: z.string(),
        variant: z.string().nullable().optional(),
        // A postcode Bilbasen does not know as Danish comes without city and region.
        location: z.object({ city: z.string().optional(), region: z.string().optional() }).nullable().optional(),
        sellerType: z.string().nullable().optional(),
      }),
    ),
    filterOptions: filters,
    // What the site searched for: an unknown Category value silently falls back to "Car".
    searchRequest: z.object({ selectedFilters: z.object({ Category: z.object({ value: z.object({ value: z.string() }) }) }) }),
    pagination: z.object({ next: z.object({ number: z.number() }).optional() }),
    hits: z.number(),
  }),
  needs: {
    page: { value: 1 },
    pageSize: { value: 30 },
    selectedFilters: { value: { Category: { value: { value: "Car" } }, Ownership: { value: { value: "Retail" } }, SellerTypes: { values: [{ value: "Private" }] } } },
  },
});
