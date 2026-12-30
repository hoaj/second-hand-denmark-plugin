// From captures/listing-show/GET-recommerce-forsale-item-id.shape.json: the item page is server-rendered and has no
// JSON API. Its schema.org JSON-LD carries price, availability and category for items for sale (not for free or wanted
// ones); the rest is read from the page by data-testid. The seller block is never read. The page sits in a declarative
// shadow root (<template shadowrootmode>), which runtime/html.ts unwraps as a browser shows it.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /recommerce/forsale/item/:id",
  effect: "read",
  rest: { method: "GET", path: "/recommerce/forsale/item/:id" },
  html: {
    fields: {
      title: 'h1[data-testid="object-title"]',
      // "Til salg", "Gives væk" or "Ønsker at købe": the first heading under the title, in every layout seen.
      tradeType: 'h1[data-testid="object-title"] + div h2, h1[data-testid="object-title"] + div span.block',
      // "11.500 kr.", in each layout's own element; the trade type's own text for a wanted item.
      priceText: 'h1[data-testid="object-title"] + div .h2',
      jsonLd: { css: 'script[type="application/ld+json"]', json: true },
      description: { css: '[data-testid="description"] .whitespace-pre-wrap', lines: true },
      // "Stand: Som ny", "Bredde: 200 cm".
      attributes: { css: 'section[aria-label="Mere information"] p', all: true },
      address: '[data-testid="object-address"]',
      // "Sidst redigeret: 28.12.2026 kl. 14:44 ・ Annonce-ID: 27951803".
      info: '[data-testid="object-info"]',
      images: { css: '[data-testid="image-gallery"] img[id^="image-"]', attr: "data-src", all: true },
      // "Markedspladsen", "Møbler og indretning", "Sofaer og lænestole", "Sofaer": on every item, JSON-LD or not.
      breadcrumbs: { css: "#breadcrumbs w-breadcrumb-item", all: true },
    },
  },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    title: z.string().min(1),
    tradeType: z.string().nullable(),
    priceText: z.string().nullable(),
    jsonLd: z
      .object({
        itemCondition: z.string().optional(),
        offers: z.object({ price: z.union([z.string(), z.number()]).optional(), availability: z.string().optional() }).optional(),
        additionalProperty: z.array(z.object({ name: z.string(), value: z.string() })).optional(),
      })
      .nullable(),
    description: z.array(z.string()).nullable(),
    attributes: z.array(z.string()),
    address: z.string().nullable(),
    info: z.string().min(1),
    images: z.array(z.string()),
    breadcrumbs: z.array(z.string()),
  }),
  needs: {
    id: { from: "GET /recommerce/forsale/search/api/search/SEARCH_ID_BAP_COMMON", pick: (r) => (r as { docs: { id: string }[] }).docs[0]?.id },
  },
});
