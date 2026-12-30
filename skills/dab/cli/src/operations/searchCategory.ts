// From captures/listing-search/GET-kategorier-id.shape.json: a category's lots across every auction, 48 a page.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listPage, listResponse } from "../lib/dab";

export default defineOperation({
  name: "GET /kategorier/:slug",
  effect: "read",
  rest: {
    method: "GET",
    path: "/kategorier/:slug",
    query: (v) => ({ search: v.search, "regions[]": v.regions, auctionStatus: v.auctionStatus, orderby: v.orderby, page: v.page }),
  },
  html: { fields: listPage },
  variables: z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    search: z.string().optional(),
    regions: z.array(z.string()).optional(),
    auctionStatus: z.enum(["0", "1", "2"]).optional(),
    orderby: z.string().optional(),
    page: z.string().regex(/^\d+$/).optional(),
  }),
  response: listResponse,
  needs: {
    slug: { from: "GET /kategorier/", pick: (r) => r.categories[0]?.href.replace(/^.*\/kategorier\//, "") },
  },
});
