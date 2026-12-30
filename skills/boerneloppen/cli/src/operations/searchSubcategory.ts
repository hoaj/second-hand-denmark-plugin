// From captures/listing-search/GET-webshop-id-id.shape.json: a subcategory's page, with its products.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listingFields, listingResponse, type Listing } from "../lib/webshop";
import { listingQuery, listingVariables } from "./searchWebshop";

const SUB = /^\/webshop\/([a-z0-9-]+)\/([a-z0-9-]+)$/;

export default defineOperation({
  name: "GET /webshop/:category/:subcategory",
  effect: "read",
  rest: { method: "GET", path: "/webshop/:category/:subcategory", query: listingQuery },
  html: { fields: listingFields },
  variables: z.object({ category: z.string().regex(/^[a-z0-9-]+$/), subcategory: z.string().regex(/^[a-z0-9-]+$/), ...listingVariables }),
  response: listingResponse,
  needs: {
    category: { from: "GET /webshop/:category", pick: (r: Listing) => r.filterLinks.map((l) => SUB.exec(l.href)?.[1]).find(Boolean) },
    subcategory: { from: "GET /webshop/:category", pick: (r: Listing) => r.filterLinks.map((l) => SUB.exec(l.href)?.[2]).find(Boolean) },
  },
});
