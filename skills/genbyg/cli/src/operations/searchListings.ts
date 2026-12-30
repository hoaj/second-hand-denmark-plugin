// From captures/listing-search/POST-rest-search.shape.json: the search page's filter form posts here and
// gets the product cards back as an HTML fragment. A POST that only reads.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { card, cardFields } from "../lib/cards";

export default defineOperation({
  name: "POST /rest/search",
  effect: "read",
  rest: {
    method: "POST",
    path: "/rest/search",
    // The whole filter set on every call: the site keeps filters in its PHP session.
    body: (v) => ({ q: v.q, specWidth: v.specWidth, specHeight: v.specHeight, specThickness: v.specThickness, sorting: v.sorting, page: v.page }),
    bodyType: "form",
  },
  variables: z.object({
    q: z.string().min(1),
    specWidth: z.string(),
    specHeight: z.string(),
    specThickness: z.string(),
    sorting: z.string(),
    page: z.string(),
  }),
  html: {
    fields: {
      total: { css: "input.js-data-result-count", attr: "value" },
      // 24 cards a page; no div.product-list when nothing matched, only the "nothing found" box.
      items: { each: "div.product-list__item", in: "div.product-list, div.header__search__results__empty", fields: cardFields },
    },
  },
  response: z.object({
    total: z.string().regex(/^\d+$/),
    items: z.array(card),
  }),
  needs: {
    q: { value: "dør" },
    specWidth: { value: "" },
    specHeight: { value: "" },
    specThickness: { value: "" },
    sorting: { value: "0" },
    page: { value: "1" },
  },
});
