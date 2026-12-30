import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listCategories from "../operations/listCategories";
import { SITE } from "../lib/vinted";

export default defineCommand({
  name: "category list",
  summary: "Vinted's categories with rough listing counts: the top level, or one category's children with --parent",
  args: z.object({ parent: z.string().optional().describe("a category id as this command prints it, to list its children") }),
  uses: [listCategories],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    if (parent !== undefined && !/^\d+$/.test(parent)) inputFailure("--parent takes a category id (a number) as `category list` prints it.");
    const { categories } = await call(listCategories, { "attribute_ids[catalog]": parent });
    return {
      site: SITE,
      categories: categories
        // Vinted's counts are rough (a child may count more than its parent; 0 for a category with listings): 0 is null.
        // A leaf and an unknown id both answer with no categories.
        .map((c) => ({ id: c.id, name: c.title, parentId: parent ?? null, count: c.item_count ? c.item_count : null })),
    };
  },
});
