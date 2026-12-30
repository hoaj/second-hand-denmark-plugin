import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getHome from "../operations/getHome";
import getCategoryMenu from "../operations/getCategoryMenu";
import { categoryId, SITE } from "../lib/genbyg";
import { topLevel, treeOf } from "../lib/categories";

export default defineCommand({
  name: "category list",
  summary: "Genbyg's categories: the top level, or the children of --parent. The ids are what `listing search --category` takes",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id from `category list` (doere-vinduer/brugte-doere): list its children"),
  }),
  uses: [getHome, getCategoryMenu],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    if (parent === undefined) return { site: SITE, categories: topLevel((await call(getHome, {})).top) };
    const id = categoryId(parent);
    const tree = await treeOf(id, { home: () => call(getHome, {}), menu: (c1) => call(getCategoryMenu, { c1 }) }, inputFailure);
    return { site: SITE, categories: tree.filter((c) => c.parentId === id) };
  },
});
