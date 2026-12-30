// From captures/listing-show/GET-c1-c2-c3-id-slug.shape.json (captured at depth 3): a product's own page.
// Its schema.org Product JSON-LD holds name, description, price, availability and condition; the HTML adds
// the specifications, every image and the stock's location. One Contract per category depth, since a path
// variable cannot hold a slash.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { productFields, productResponse } from "../lib/product";
import { productPath, segmentVars } from "../lib/genbyg";

export default defineOperation({
  name: "GET /:c1/:c2/:c3/:c4/:id/:slug",
  effect: "read",
  rest: { method: "GET", path: "/:c1/:c2/:c3/:c4/:id/:slug" },
  variables: z.object({
    c1: z.string().min(1),
    c2: z.string().min(1),
    c3: z.string().min(1),
    c4: z.string().min(1),
    id: z.string().regex(/^\d+$/),
    slug: z.string().min(1),
  }),
  html: { fields: productFields },
  response: productResponse,
  // The first product of a category at the same depth.
  needs: {
    c1: { from: "POST /:c1/:c2/:c3/:c4/load", pick: (r) => segmentVars(productPath(r.items[0]?.url ?? "")?.category ?? [])["c1"] },
    c2: { from: "POST /:c1/:c2/:c3/:c4/load", pick: (r) => segmentVars(productPath(r.items[0]?.url ?? "")?.category ?? [])["c2"] },
    c3: { from: "POST /:c1/:c2/:c3/:c4/load", pick: (r) => segmentVars(productPath(r.items[0]?.url ?? "")?.category ?? [])["c3"] },
    c4: { from: "POST /:c1/:c2/:c3/:c4/load", pick: (r) => segmentVars(productPath(r.items[0]?.url ?? "")?.category ?? [])["c4"] },
    id: { from: "POST /:c1/:c2/:c3/:c4/load", pick: (r) => productPath(r.items[0]?.url ?? "")?.id },
    slug: { from: "POST /:c1/:c2/:c3/:c4/load", pick: (r) => productPath(r.items[0]?.url ?? "")?.slug },
  },
});
