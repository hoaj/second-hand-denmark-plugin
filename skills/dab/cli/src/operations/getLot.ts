// From captures/listing-show/GET-lot-id.shape.json and GET-auktioner-id-lots-id-id.shape.json:
// /lot/<hash> redirects to the lot's page; a hash the site does not know redirects to the lot list.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { lotPage, lotResponse } from "../lib/dab";

export default defineOperation({
  name: "GET /lot/:id",
  effect: "read",
  rest: { method: "GET", path: "/lot/:id" },
  html: { fields: lotPage },
  variables: z.object({ id: z.string().regex(/^[A-Za-z0-9]{10}$/) }),
  response: lotResponse,
  needs: { id: { from: "GET /kategorier/:slug", pick: (r) => r.lots[0]?.id } },
});
