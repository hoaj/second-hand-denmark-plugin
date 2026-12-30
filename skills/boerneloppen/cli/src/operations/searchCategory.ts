// From captures/listing-search/GET-webshop-id.shape.json and captures/category-list/GET-webshop-id.shape.json:
// a top category's page, with its products and its subcategories in the filter.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { listingFields, listingResponse, type Listing } from "../lib/webshop";
import { listingQuery, listingVariables } from "./searchWebshop";

export default defineOperation({
  name: "GET /webshop/:category",
  effect: "read",
  rest: { method: "GET", path: "/webshop/:category", query: listingQuery },
  html: { fields: listingFields },
  variables: z.object({ category: z.string().regex(/^[a-z0-9-]+$/), ...listingVariables }),
  response: listingResponse,
  needs: {
    category: { from: "GET /webshop", pick: (r: Listing) => r.filterLinks.map((l) => /^\/webshop\/([a-z0-9-]+)$/.exec(l.href)?.[1]).find(Boolean) },
  },
});
