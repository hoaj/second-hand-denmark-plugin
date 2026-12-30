// The ended (sold) auctions' list, /auction/closed/: the same cards as the open list (captures/listing-search/GET-auction.shape.json),
// marked product_card--ended. Region and reserve filters are ignored there.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listFields, listResponse, listVariables } from "../lib/klaravik";

export default defineOperation({
  name: "GET /auction/closed/",
  effect: "read",
  rest: { method: "GET", path: "/auction/closed/", query: (v) => ({ searchtext: v.searchtext, setsortflag: v.setsortflag, curpage: v.curpage }) },
  html: { fields: listFields },
  variables: z.object(listVariables),
  response: listResponse,
});
