import { z } from "zod";
import { defineCommand } from "../runtime/command";
import { listPlaces, MAX_CENTRE_KM } from "../lib/places";

export default defineCommand({
  name: "location list",
  summary: `The Danish towns, villages and postcodes \`listing search --location\` takes (a built-in table), each with the Facebook city page its search is centred on; places more than ${MAX_CENTRE_KM} km from one (Anholt) cannot be searched`,
  args: z.object({ query: z.string().min(1).optional().describe("only places whose name or municipality contains this, or whose postcode starts with it") }),
  uses: [],
  output: z.object({
    site: z.string().min(1),
    locations: z.array(
      z.object({
        name: z.string().min(1),
        municipality: z.string(),
        postcodes: z.array(z.number()),
        latitude: z.number(),
        longitude: z.number(),
        facebookCityId: z.string().min(1),
        facebookCity: z.string().min(1),
        distanceKm: z.number(),
        searchable: z.boolean(),
      }),
    ),
  }),
  run: async (args) => ({
    site: "facebook-marketplace",
    locations: listPlaces(args.query).map((l) => ({
      name: l.name,
      municipality: l.municipality,
      postcodes: [...l.postcodes],
      latitude: l.latitude,
      longitude: l.longitude,
      facebookCityId: l.centre.id,
      facebookCity: l.centre.name,
      distanceKm: l.centre.km,
      searchable: l.centre.km <= MAX_CENTRE_KM,
    })),
  }),
});
