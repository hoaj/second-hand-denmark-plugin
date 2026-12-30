import { z } from "zod";
import { defineCommand } from "../runtime/command";
import FilterLocationByAreaListItem from "../operations/FilterLocationByAreaListItem";
import { AREA_QUERY, SITE, areas } from "../lib/guloggratis";

export default defineCommand({
  name: "region list",
  summary: "Every area `listing search --region` takes: Denmark (and Færøerne and Grønland when they have listings), its regions and their towns, with listing counts; areas abroad are left out",
  args: z.object({}),
  uses: [FilterLocationByAreaListItem],
  output: z.object({
    site: z.string().min(1),
    regions: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async (_a, { call }) => ({ site: SITE, regions: areas((await call(FilterLocationByAreaListItem, AREA_QUERY)).data.filterAreasGrouped) }),
});
