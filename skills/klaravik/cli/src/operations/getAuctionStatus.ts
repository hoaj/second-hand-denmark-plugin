// From captures/listing-show/GET-ajaxProductJson.php.shape.json: the JSON the auction's page asks for its bid box.
// Only the VAT rate, the leading bid, the bid count, the reserve status and whether the auction is open are read;
// its bid history (pseudonymous bidder numbers) is never read.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /ajaxProductJson.php",
  effect: "read",
  rest: { method: "GET", path: "/ajaxProductJson.php", query: (v) => ({ id: v.id }) },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    response: z.object({
      vat: z.number().nullable().optional(),
      bidBox: z.object({ bid: z.number().nullable() }).nullable().optional(),
      reservePriceStatus: z.string().nullable().optional(),
      closeBox: z.object({ status: z.string().nullable().optional(), auctionEndTimeUnix: z.number().nullable().optional() }).nullable().optional(),
      biddingBox: z.object({ noBids: z.number().nullable().optional() }).nullable().optional(),
    }),
  }),
  needs: {
    id: { from: "GET /auction/", pick: (r) => r.listings[0]?.cardId.replace("product_card--", "") },
  },
});
