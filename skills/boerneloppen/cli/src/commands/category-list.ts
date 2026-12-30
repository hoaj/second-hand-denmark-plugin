import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import searchWebshop from "../operations/searchWebshop";
import searchCategory from "../operations/searchCategory";
import { categoriesUnder } from "../lib/webshop";

export default defineCommand({
  name: "category list",
  summary: "The webshop's categories: the top ones, or with --parent a category's subcategories (ids for `listing search --category`)",
  args: z.object({ parent: z.string().optional().describe("a category id from this list (toj); its subcategories are listed") }),
  uses: [searchWebshop, searchCategory],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    if (parent === undefined) {
      const top = await call(searchWebshop, {});
      return { site: "boerneloppen", categories: categoriesUnder(top.filterLinks, "") };
    }
    const m = /^([a-z0-9-]+)(?:\/([a-z0-9-]+))?$/.exec(parent.trim());
    if (!m) inputFailure("--parent takes a category id as `category list` prints it: toj, or toj/flyverdragter.");
    const [, category, subcategory] = m;
    const page = await call(searchCategory, { category: category! }).catch((e) => {
      if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) inputFailure("No category with that --parent id: see `category list`.");
      throw e;
    });
    const children = categoriesUnder(page.filterLinks, category!);
    if (!subcategory) return { site: "boerneloppen", categories: children };
    // A subcategory has no children of its own.
    if (!children.some((c) => c.id === `${category}/${subcategory}`)) inputFailure("No category with that --parent id: see `category list`.");
    return { site: "boerneloppen", categories: [] };
  },
});
