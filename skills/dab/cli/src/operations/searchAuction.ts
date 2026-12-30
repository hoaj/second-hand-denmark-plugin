// From captures/listing-search/GET-auktioner-id.shape.json: one auction's lots, matched by a word.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listPage, listResponse } from "../lib/dab";

export default defineOperation({
  name: "GET /auktioner/:slug",
  effect: "read",
  rest: {
    method: "GET",
    path: "/auktioner/:slug",
    query: (v) => ({ search: v.search, auctionStatus: v.auctionStatus, orderby: v.orderby, page: v.page }),
  },
  html: { fields: listPage },
  variables: z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/),
    search: z.string().optional(),
    auctionStatus: z.enum(["0", "1", "2"]).optional(),
    orderby: z.string().optional(),
    page: z.string().regex(/^\d+$/).optional(),
  }),
  response: listResponse,
  needs: {
    slug: { from: "GET /kategorier/:slug", pick: (r) => r.lots[0]?.href.match(/^\/auktioner\/([^/]+)\//)?.[1] },
  },
});
