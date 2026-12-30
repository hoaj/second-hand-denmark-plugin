// From captures/listing-show/GetListing.shape.json. Trimmed: nothing about the seller (name,
// phone, avatar, ratings, address) is asked for; the place is postcode and town only, since
// displayAddress can hold a street address. The page also sends RegisterListingView, a view
// counter, which site.ts never lets out.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GetListing",
  effect: "read",
  graphql: `query GetListing($id: UUID!) {
  listing(id: $id) {
    id
    title
    url
    description
    status
    draftFinishedAt
    price { raw }
    images { url(size: Listing1280x1280) }
    zipcode
    city
    leafCategory { title url }
    listingFields { field { title slug } value }
  }
}`,
  variables: z.object({ id: z.string().uuid() }),
  response: z.object({
    data: z.object({
      listing: z
        .object({
          id: z.string().min(1),
          title: z.string(),
          url: z.string().min(1),
          description: z.string().nullable(),
          status: z.string().nullable(),
          draftFinishedAt: z.string().nullable(),
          price: z.object({ raw: z.number().nullable() }).nullable(),
          images: z.array(z.object({ url: z.string().nullable() })).nullable(),
          zipcode: z.string().nullable(),
          city: z.string().nullable(),
          leafCategory: z.object({ title: z.string(), url: z.string() }).nullable(),
          listingFields: z
            .array(z.object({ field: z.object({ title: z.string(), slug: z.string() }).nullable(), value: z.string().nullable() }))
            .nullable(),
        })
        .nullable(),
    }),
  }),
  needs: { id: { from: "SearchPageSearch", pick: (r) => r.data.search.listings[0]?.id } },
});
