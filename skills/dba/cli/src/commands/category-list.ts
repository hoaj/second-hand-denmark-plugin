import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import { findNode, type Node } from "../lib/tree";

export default defineCommand({
  name: "category list",
  summary: "DBA's marketplace categories, one level at a time, with how many listings each holds",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id from this list: its subcategories instead of the top level"),
  }),
  uses: [searchListings],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    // An empty search answers with the whole category tree and every category's count.
    const r = await call(searchListings, {});
    const top = r.filters.find((f) => f.name === "category")?.filter_items ?? [];
    let level: Node[] = top;
    if (parent) {
      const node = findNode(top, parent);
      if (!node) inputFailure("No category with that --parent id: run `category list` without it.");
      level = node.filter_items ?? [];
    }
    return {
      site: "dba",
      categories: level.map((c) => ({ id: c.value, name: c.display_name, parentId: parent ?? null, count: c.hits ?? null })),
    };
  },
});
