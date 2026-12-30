import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import { findNode, type Node } from "../lib/tree";
import { VEHICLES } from "../lib/vehicles";

export default defineCommand({
  name: "category list",
  summary: "DBA's marketplace categories, one level at a time, with how many listings each holds, and its vehicle types (mobility:car, mobility:boat, ...)",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id from this list: its subcategories instead of the top level"),
  }),
  uses: [searchListings],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    // A vehicle type has no subcategories.
    if (parent && VEHICLES.some((v) => v.id === parent)) return { site: "dba", categories: [] };
    // An empty search answers with the whole category tree and every category's count.
    const r = await call(searchListings, {});
    const top = r.filters.find((f) => f.name === "category")?.filter_items ?? [];
    let level: Node[] = top;
    if (parent) {
      const node = findNode(top, parent);
      if (!node) inputFailure("No category with that --parent id: run `category list` without it.");
      level = node.filter_items ?? [];
    }
    const categories = level.map((c) => ({ id: c.value, name: c.display_name, parentId: parent ?? null, count: c.hits ?? null }));
    // The vehicle types follow the marketplace's top level. Each has its own search, so no count comes with them.
    if (!parent) categories.push(...VEHICLES.map((v) => ({ id: v.id, name: v.name, parentId: null, count: null })));
    return { site: "dba", categories };
  },
});
