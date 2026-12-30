import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import listCategories from "../operations/listCategories";
import { CATEGORY_ID, SITE, categoryId } from "../lib/dab";

export default defineCommand({
  name: "category list",
  summary: "The site's 25 categories with their open lot counts; ids are what `listing search --category` takes. The categories have no children",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id as this command prints it, e.g. sport-fritid-1; the site's categories have no children, so this lists none"),
  }),
  uses: [listCategories],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    if (parent !== undefined && !CATEGORY_ID.test(parent)) inputFailure("--parent takes a category id as `category list` prints it, e.g. sport-fritid-1.");
    const { categories } = await call(listCategories, {});
    const all = categories.map((c) => {
      const n = c.count?.match(/\d[\d.]*/)?.[0];
      return { id: categoryId(c.href), name: c.name, parentId: null, count: n ? Number(n.replace(/\./g, "")) : null };
    });
    if (parent === undefined) return { site: SITE, categories: all };
    if (!all.some((c) => c.id === parent)) inputFailure(`No category ${parent}: run \`category list\` to see the ids.`);
    return { site: SITE, categories: [] };
  },
});
