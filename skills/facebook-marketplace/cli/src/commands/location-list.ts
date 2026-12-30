import { z } from "zod";
import { defineCommand } from "../runtime/command";
import { LOCATIONS } from "../lib/places";

export default defineCommand({
  name: "location list",
  summary: "The Danish cities `listing search --location` takes (a built-in table of Facebook city-page ids)",
  args: z.object({}),
  uses: [],
  output: z.object({
    site: z.string().min(1),
    locations: z.array(z.object({ id: z.string().min(1), name: z.string().min(1) })),
  }),
  run: async () => ({ site: "facebook-marketplace", locations: LOCATIONS.map((l) => ({ id: l.id, name: l.name })) }),
});
