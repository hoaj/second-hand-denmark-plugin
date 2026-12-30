// From captures/listing-search/POST-c1-c2-c3-load.shape.json (captured at depth 3): a leaf category's
// filter form posts here and gets JSON around the product cards' HTML. A POST that only reads. One Contract per
// category depth, since a path variable cannot hold a slash.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { card, cardFields, loadedCards } from "../lib/cards";

const answer = z.object({ data: z.string(), page: z.number(), total: z.number(), total_pages: z.number() });

export default defineOperation({
  name: "POST /:c1/:c2/:c3/:c4/load",
  effect: "read",
  rest: {
    method: "POST",
    path: "/:c1/:c2/:c3/:c4/load",
    query: (v) => ({ page: v.page }),
    // The whole filter set on every call: the site keeps filters in its PHP session.
    body: (v) => ({ width: v.width, height: v.height, thickness: v.thickness, sorting: v.sorting }),
    bodyType: "form",
  },
  variables: z.object({
    c1: z.string().min(1),
    c2: z.string().min(1),
    c3: z.string().min(1),
    c4: z.string().min(1),
    page: z.string(),
    width: z.string(),
    height: z.string(),
    thickness: z.string(),
    sorting: z.string(),
  }),
  html: {
    // The cards come as HTML in `data`; the totals beside it are carried into the picked object through an
    // element put in front of that HTML, since html.fields reads only the HTML.
    from: (body) => {
      const b = answer.parse(body);
      return `<div id="cli-totals" data-total="${b.total}" data-total-pages="${b.total_pages}"></div>${loadedCards(b.data)}`;
    },
    fields: {
      total: { css: "div#cli-totals", attr: "data-total" },
      totalPages: { css: "div#cli-totals", attr: "data-total-pages" },
      // 12 cards a page; div.no-results instead of div.product-list when nothing matched (or past the last page).
      items: { each: "div.product-list__item", in: "div.product-list, div.no-results", fields: cardFields },
    },
  },
  response: z.object({
    total: z.string().regex(/^\d+$/),
    totalPages: z.string().regex(/^\d+$/),
    items: z.array(card),
  }),
  needs: {
    c1: { value: "doere-vinduer" },
    c2: { value: "brugte-doere" },
    c3: { value: "yderdoere" },
    c4: { value: "terrassedoere" },
    page: { value: "1" },
    width: { value: "" },
    height: { value: "" },
    thickness: { value: "" },
    sorting: { value: "0" },
  },
});
