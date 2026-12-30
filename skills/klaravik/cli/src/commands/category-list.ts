import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listAuctions from "../operations/listAuctions";
import { SITE, flatCategories } from "../lib/klaravik";

export default defineCommand({
  name: "category list",
  summary: "Klaravik's top categories with their open-auction counts, or the children of one category; ids are what `listing search --category` takes",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id as this command prints it (entreprenor); lists its children"),
  }),
  uses: [listAuctions],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    const all = flatCategories((await call(listAuctions, {})).categories);
    if (parent !== undefined && !all.some((c) => c.id === parent)) inputFailure(`No category ${parent}: run \`category list\` to see the ids.`);
    return { site: SITE, categories: all.filter((c) => c.parentId === (parent ?? null)) };
  },
});
