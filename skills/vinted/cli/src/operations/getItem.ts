// From captures/listing-show/GET-items-id.shape.json: the item page is server-rendered, with a schema.org
// Product in JSON-LD. /items/:id answers 307 to /items/:id-<slug> on the same host.
// About 1.7 MB a page, and www.vinted.dk answers about 15 of them in a burst, then 429 for about a minute.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /items/:id",
  effect: "read",
  rest: { method: "GET", path: "/items/:id" },
  html: {
    fields: {
      ld: { css: 'script[type="application/ld+json"]', json: true },
      // The asking price as shown to a Danish visitor, converted to kroner ("53,96 kr."); JSON-LD holds the seller's currency.
      price: '[data-testid="item-price"]',
      url: { css: 'meta[property="og:url"]', attr: "content" },
      // The gallery is rendered more than once (phone and desktop): the command drops repeats.
      images: { css: 'img[data-testid^="item-photo-"]', attr: "src", all: true },
      crumbs: { css: 'a[data-testid="breadcrumb"]', all: true },
      attributes: {
        each: '.details-list__item[data-testid^="item-attributes-"]',
        in: ".details-list--details",
        fields: {
          name: ".details-list__item-value:first-child",
          value: ".details-list__item-value:nth-child(2)",
        },
      },
    },
  },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    ld: z.object({
      name: z.string().min(1),
      description: z.string().nullish(),
      offers: z.object({
        availability: z.string().nullish(),
        itemCondition: z.string().nullish(),
        // The seller's own currency, which is their Vinted country's: DKK only for a seller in Denmark
        // (Vinted's Danish site), SEK, PLN, EUR... for the others. The only sign of the seller's country Vinted shows.
        priceCurrency: z.string().regex(/^[A-Z]{3}$/),
      }),
      category: z.string().nullish(),
      // The brand row on the page is a menu, not a plain attribute: its name comes from here ("" when none).
      brand: z.object({ name: z.string().nullish() }).nullish(),
    }),
    price: z.string().nullable(),
    url: z.string().nullable(),
    images: z.array(z.string()),
    crumbs: z.array(z.string()),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string().nullable() })),
  }),
  needs: { id: { from: "GET /svc-catalogue/items", pick: (r) => (r.items[0] ? String(r.items[0].id) : undefined) } },
});
