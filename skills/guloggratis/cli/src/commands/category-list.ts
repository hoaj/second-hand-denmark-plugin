import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import DesktopCategoryTree from "../operations/DesktopCategoryTree";
import { SITE, categoryId, categoryPath } from "../lib/guloggratis";

export default defineCommand({
  name: "category list",
  summary: "The top categories with their listing counts, or the children of one category; ids are what `listing search --category` takes",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id as this command prints it, e.g. sport-og-fritid; lists its children"),
  }),
  uses: [DesktopCategoryTree],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    const path = parent === undefined ? undefined : categoryPath(parent);
    if (path === null) inputFailure("--parent takes a category id as `category list` prints it, e.g. sport-og-fritid.");
    const t = (await call(DesktopCategoryTree, { filterQuery: { category: path, weapons: true, categoryFields: [] } })).data.filterCategories;
    if (!path) return { site: SITE, categories: t.categories.map((c) => ({ id: categoryId(c.url), name: c.title, parentId: null, count: c.listingCount })) };
    const unknown = () => inputFailure(`No category ${parent}: run \`category list\` to see the ids.`);
    if (!t.parentCategory) return unknown();
    // A leaf answers with its parent and its siblings: it has no children of its own.
    if (t.parentCategory.url !== path) {
      if (t.categories.some((c) => c.url === path && c.isLeaf)) return { site: SITE, categories: [] };
      return unknown();
    }
    const parentId = categoryId(path);
    return { site: SITE, categories: t.categories.map((c) => ({ id: categoryId(c.url), name: c.title, parentId, count: c.listingCount })) };
  },
});
