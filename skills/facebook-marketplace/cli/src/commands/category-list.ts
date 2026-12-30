import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { CATEGORIES } from "../lib/categories";

export default defineCommand({
  name: "category list",
  summary: "Marketplace categories (a built-in table of Facebook's slugs): top level, or one category's children with --parent",
  args: z.object({ parent: z.string().min(1).optional().describe("a category id: list its children instead of the top level") }),
  uses: [],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }) => {
    if (parent !== undefined && !CATEGORIES.some((c) => c.id === parent)) inputFailure(`No category ${JSON.stringify(parent)}: run \`category list\` to see the ids.`);
    const categories = CATEGORIES.filter((c) => c.parentId === (parent ?? null)).map((c) => ({ id: c.id, name: c.name, parentId: c.parentId, count: null }));
    return { site: "facebook-marketplace", categories };
  },
});
