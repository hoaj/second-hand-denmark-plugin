import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchItems from "../operations/searchItems";
import { BASE_FILTER, facet, INDEX, levelOf, MAX_LEVEL, QUIET, SEP } from "../lib/sellpy";

export default defineCommand({
  name: "category list",
  summary: "Sellpy's categories with live item counts: the top level (Kvinder, Mænd, Børn, Ting, Skønhed), or one category's children",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id (its path, Kvinder > Tøj) whose children to list; the top level when left out"),
  }),
  uses: [searchItems],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    const level = parent === undefined ? -1 : levelOf(parent);
    if (level > MAX_LEVEL) inputFailure("--parent takes a category id as `category list` prints it.");
    const child = `categories.lvl${level + 1}`;
    const own = `categories.lvl${level}`;
    const facets = [...(parent ? [own] : []), ...(level < MAX_LEVEL ? [child] : [])];
    const r = await call(searchItems, {
      requests: [
        {
          indexName: INDEX.relevance,
          query: "",
          page: 0,
          hitsPerPage: 0,
          filters: BASE_FILTER,
          ...(parent && { facetFilters: [[facet(own, parent)]] }),
          facets,
          maxValuesPerFacet: 1000,
          ...QUIET,
        },
      ],
    });
    const res = r.results[0]!;
    if (parent && res.facets?.[own]?.[parent] === undefined) inputFailure("No category with that --parent id: run `category list`.");
    const prefix = parent ? parent + SEP : "";
    const categories = Object.entries(res.facets?.[child] ?? {})
      .filter(([path]) => path.startsWith(prefix) && !path.slice(prefix.length).includes(SEP))
      .map(([path, count]) => ({ id: path, name: path.slice(prefix.length), parentId: parent ?? null, count }));
    return { site: "sellpy", categories };
  },
});
