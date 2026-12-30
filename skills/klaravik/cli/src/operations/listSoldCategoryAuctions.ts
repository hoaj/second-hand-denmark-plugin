// One category's ended (sold) auctions, /auction/closed/<category>/: the same cards as the open list.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listFields, listResponse, listVariables, type CategoryNode } from "../lib/klaravik";

export default defineOperation({
  name: "GET /auction/closed/:category/",
  effect: "read",
  rest: { method: "GET", path: "/auction/closed/:category/", query: (v) => ({ searchtext: v.searchtext, setsortflag: v.setsortflag, curpage: v.curpage }) },
  html: { fields: listFields },
  variables: z.object({ category: z.string().min(1), ...listVariables }),
  response: listResponse,
  needs: {
    category: { from: "GET /auction/", pick: (r: { categories: CategoryNode[] }) => r.categories.find((c) => !c.showOnlyInParent)?.url },
  },
});
