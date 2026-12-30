// From captures/vehicle-show/GET-mobility-item-id.shape.json: a vehicle's page (car, motorcycle, boat, caravan, ...)
// is server-rendered and has no JSON API. Its schema.org JSON-LD (a BreadcrumbList and, on a page with pictures, a
// Product) carries price, availability, images and the category path; the rest is read from the page's sections. The
// seller block is never read. The same page template serves every vehicle type.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /mobility/item/:id",
  effect: "read",
  rest: { method: "GET", path: "/mobility/item/:id" },
  html: {
    fields: {
      title: "h1",
      // "139.900 kr.", under "Pris" or "Samlet pris", on every page: the price where there is no Product JSON-LD.
      priceText: "p.s-text-subtle + h2",
      // The BreadcrumbList and the Product, in that order; a page without pictures has no Product.
      jsonLd: { css: 'script[type="application/ld+json"]', all: true, json: true },
      description: { css: '[data-testid="expandable-section"] .whitespace-pre-wrap', lines: true },
      // "Mærke: Peugeot", "Modelår: 2012", "Kilometertal: 150.900 km", "Bilen står i: Danmark".
      specs: { each: "div", in: "section.key-info dl", fields: { name: "dt", value: "dd" } },
      // "Udstyr": a list of extras, on some pages.
      equipment: { css: 'section:has(> h2:contains("Udstyr")) li', all: true },
      // "2400 København NV", or a dealer's "Falkevej 33, 4600 Køge".
      address: 'div:has(> h2:contains("Placering")) w-button',
      // "30. dec. 2026, 11.31": when the listing was last updated.
      updated: 'div:has(> p:contains("Opdateret")) > p.font-bold',
      images: { css: 'img[id^="gallery-image-"]', attr: "srcset", all: true },
    },
  },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    title: z.string().min(1),
    priceText: z.string().nullable(),
    jsonLd: z.array(
      z.object({
        "@type": z.string(),
        offers: z.object({ price: z.union([z.string(), z.number()]).optional(), availability: z.string().optional() }).optional(),
        itemListElement: z.array(z.object({ item: z.object({ name: z.string() }) })).optional(),
      }),
    ),
    description: z.array(z.string()).nullable(),
    specs: z.array(z.object({ name: z.string().min(1), value: z.string().nullable() })),
    equipment: z.array(z.string()),
    address: z.string().nullable(),
    updated: z.string().nullable(),
    images: z.array(z.string().nullable()),
  }),
  needs: {
    id: { from: "GET /mobility/search/api/search/:searchKey", pick: (r) => (r as { docs: { id: string }[] }).docs[0]?.id },
  },
});
