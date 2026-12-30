// From captures/listing-search/SearchPageSearch.shape.json (GraphQL query, sent as a POST that only reads).
// Trimmed: no seller name, phone, avatar or user id is asked for, and promotedListings (paid
// placements) are left out. createdAt is not in the frontend's query; the API answers it on the
// same type. latitude/longitude/distance are the filter the site sends after its address search. The API
// takes only a whole-km distance and no page after 100 (BAD_USER_INPUT otherwise).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "SearchPageSearch",
  effect: "read",
  graphql: `query SearchPageSearch($filters: SearchFiltersInput!, $pagination: PaginationInput!) {
  search(filters: $filters, pagination: $pagination) {
    category { url }
    listings {
      id
      title
      url
      price { raw }
      listingFields { slug value }
      isTransactionEnabled
      images { url(size: Listing640x640) }
      city
      zipcode
      createdAt
      user { isBusiness }
    }
    pagination { total hasNext }
  }
}`,
  variables: z.object({
    filters: z.object({
      term: z.string().min(1).optional(),
      category: z.string().min(1).optional(),
      priceFrom: z.number().int().min(0).optional(),
      priceTo: z.number().int().min(0).optional(),
      area: z.array(z.string().min(1)).optional(),
      zipcode: z.string().min(1).optional(),
      latitude: z.number().optional(),
      longitude: z.number().optional(),
      distance: z.number().int().positive().optional(),
      userType: z.enum(["Private", "Business"]).optional(),
      sorting: z.string().min(1),
      weapons: z.boolean(),
      categoryFields: z.array(z.unknown()),
    }),
    pagination: z.object({ perPage: z.number().int().positive(), page: z.number().int().positive().max(100) }),
  }),
  response: z.object({
    data: z.object({
      search: z.object({
        category: z.object({ url: z.string() }).nullable(),
        listings: z.array(
          z.object({
            id: z.string().min(1),
            title: z.string(),
            url: z.string().min(1),
            price: z.object({ raw: z.number().nullable() }).nullable(),
            listingFields: z.array(z.object({ slug: z.string(), value: z.string().nullable() })).nullable(),
            isTransactionEnabled: z.boolean().nullable(),
            images: z.array(z.object({ url: z.string().nullable() })).nullable(),
            city: z.string().nullable(),
            zipcode: z.string().nullable(),
            createdAt: z.string().nullable(),
            user: z.object({ isBusiness: z.boolean().nullable() }).nullable(),
          }),
        ),
        pagination: z.object({ total: z.number(), hasNext: z.boolean() }),
      }),
    }),
  }),
  needs: {
    filters: { value: { term: "sofa", sorting: "Relevancy", weapons: true, categoryFields: [] } },
    pagination: { value: { perPage: 60, page: 1 } },
  },
});
