// From captures/listing-search/GeoLocationSuggestion.shape.json: the site's "Fra adresse" box,
// which turns an address into the point its distance filter needs.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GeoLocationSuggestion",
  effect: "read",
  graphql: `query GeoLocationSuggestion($filter: GeoLocationFilter!) {
  getLocationSuggestion(filter: $filter) { formattedAddress latitude longitude }
}`,
  variables: z.object({ filter: z.object({ address: z.string().min(1) }) }),
  response: z.object({
    data: z.object({
      getLocationSuggestion: z.array(
        z.object({ formattedAddress: z.string().nullable(), latitude: z.number(), longitude: z.number() }),
      ),
    }),
  }),
  needs: { filter: { value: { address: "Kongensgade 1, 5000 Odense" } } },
});
