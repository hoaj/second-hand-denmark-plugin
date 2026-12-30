// From captures/listing-show/GET-auktioner-id-lots-id-id.shape.json: a lot's page by the link the site gives it.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { lotPage, lotResponse } from "../lib/dab";

const lotPath = (href: string) => href.match(/^\/auktioner\/([^/]+)\/lots\/(\d+)\/([^/?#]+)/);

export default defineOperation({
  name: "GET /auktioner/:auction/lots/:number/:slug",
  effect: "read",
  rest: { method: "GET", path: "/auktioner/:auction/lots/:number/:slug" },
  html: { fields: lotPage },
  variables: z.object({
    auction: z.string().regex(/^[a-z0-9-]+$/),
    number: z.string().regex(/^\d+$/),
    slug: z.string().regex(/^[A-Za-z0-9-]+$/),
  }),
  response: lotResponse,
  needs: {
    auction: { from: "GET /kategorier/:slug", pick: (r) => lotPath(r.lots[0]?.href ?? "")?.[1] },
    number: { from: "GET /kategorier/:slug", pick: (r) => lotPath(r.lots[0]?.href ?? "")?.[2] },
    slug: { from: "GET /kategorier/:slug", pick: (r) => lotPath(r.lots[0]?.href ?? "")?.[3] },
  },
});
