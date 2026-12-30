// From captures/listing-search/GET-auction-id.shape.json: one category's open auctions. The category is its path
// (entreprenor/gravemaskiner), sent as one segment with its slashes encoded, which the site takes like the plain path.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listFields, listResponse, listVariables, type CategoryNode } from "../lib/klaravik";

export default defineOperation({
  name: "GET /auction/:category/",
  effect: "read",
  rest: {
    method: "GET",
    path: "/auction/:category/",
    query: (v) => ({ searchtext: v.searchtext, setsortflag: v.setsortflag, curpage: v.curpage, "setcountyflag[]": v.region, reserve: v.reserve }),
  },
  html: { fields: listFields },
  variables: z.object({ category: z.string().min(1), ...listVariables, region: z.string().optional(), reserve: z.string().optional() }),
  response: listResponse,
  needs: {
    // A subcategory, so the check also covers the encoded slash.
    category: { from: "GET /auction/", pick: (r: { categories: CategoryNode[] }) => r.categories.flatMap((c) => c.children ?? []).find((c) => !c.showOnlyInParent && (c.numberOfProducts ?? 0) > 0)?.url },
  },
});
