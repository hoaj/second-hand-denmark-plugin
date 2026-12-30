// From captures/listing-search/GET-auction.shape.json (also captures/category-list/GET-auction.shape.json): the page
// itself carries the open auctions' cards, the total in a script, and the category tree in window.cachedCategories.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { categoryTree, listFields, listResponse, listVariables } from "../lib/klaravik";

export default defineOperation({
  name: "GET /auction/",
  effect: "read",
  rest: {
    method: "GET",
    path: "/auction/",
    query: (v) => ({ searchtext: v.searchtext, setsortflag: v.setsortflag, curpage: v.curpage, "setcountyflag[]": v.region, reserve: v.reserve }),
  },
  html: { fields: { ...listFields, categories: { css: "script", jsVar: "cachedCategories" } } },
  variables: z.object({ ...listVariables, region: z.string().optional(), reserve: z.string().optional() }),
  response: listResponse.extend({ categories: categoryTree }),
});
