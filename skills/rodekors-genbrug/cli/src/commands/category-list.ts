import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchCategories from "../operations/searchCategories";
import searchProducts from "../operations/searchProducts";
import { SITE, withKey } from "../lib/clerk";

// The shop's collections include internal ones: staff barcode lists named after a person, and system or test
// collections. They are never printed.
const INTERNAL = /stregkode|må ikke slet|testlokation|demolokation/i;

export default defineCommand({
  name: "category list",
  summary: "The webshop's categories (Shopify collections: product types, themes and one per Red Cross shop), with in-stock counts for the largest",
  args: z.object({
    parent: z.string().optional().describe("a category id: its children (the site's categories are flat, so none have any)"),
  }),
  uses: [searchCategories, searchProducts],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(
      z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() }),
    ),
  }),
  run: async ({ parent }, { call, session }) => {
    const r = await withKey(session, (key) => call(searchCategories, { key, query: "", limit: "500", attributes: JSON.stringify(["id", "name", "parent", "url"]) }));
    // Clerk gives counts as a facet of an empty search; it holds the 100 largest categories, the rest count null.
    const facets = await withKey(session, (key) => call(searchProducts, { key, query: "", attributes: ["id"], limit: 1, offset: 0, facets: ["categories"] }));
    const counts = new Map((facets.results.products.facets?.categories ?? []).map((f) => [f.v, f.c]));
    const seen = new Set<string>();
    const all = r.categories
      .filter((c) => c.name.trim() && !INTERNAL.test(c.name))
      .map((c) => ({ id: String(c.id), name: c.name.trim(), parentId: c.parent == null ? null : String(c.parent), count: counts.get(String(c.id)) ?? null }))
      .filter((c) => !seen.has(c.id) && seen.add(c.id))
      .sort((a, b) => a.name.localeCompare(b.name, "da"));
    if (parent !== undefined && !all.some((c) => c.id === parent)) inputFailure("No category with that --parent id: run `category list`.");
    return { site: SITE, categories: all.filter((c) => c.parentId === (parent ?? null)) };
  },
});
