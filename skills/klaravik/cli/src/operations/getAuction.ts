// From captures/listing-show/GET-auction-product-id.shape.json: the auction's page. Its ld+json Product carries the
// title, description, brand, leading bid, end time and availability; the HTML adds the place, the start time, the
// seller's line of business, the spec and condition tables and the gallery. The page's bid history is never read.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const pair = z.object({ key: z.string().nullable(), value: z.string().nullable() });

export default defineOperation({
  name: "GET /auction/product/:slug/",
  effect: "read",
  rest: { method: "GET", path: "/auction/product/:slug/" },
  html: {
    fields: {
      product: { css: 'script[type="application/ld+json"]:contains("\\"sku\\"")', json: true },
      breadcrumbs: { css: 'script[type="application/ld+json"]:contains("BreadcrumbList")', json: true },
      images: { css: 'a[data-fancybox="object_gallery"]', attr: "href", all: true },
      place: "span.object-position__municipallity",
      start: { css: "button[data-object-id][data-auction-start]", attr: "data-auction-start" },
      sellerKind: "span.product-grid__company-type span",
      highlights: {
        each: ".object-information__highlight-item",
        in: "div.product-grid",
        fields: { key: ".object-information__highlight-key", value: ".object-information__highlight-value" },
      },
      specs: {
        each: ".object-information__item",
        in: "div.product-grid",
        fields: { key: ".object-information__item-key", value: ".object-information__item-value" },
      },
      conditionNotes: {
        each: ".product-condition__specifics > div",
        in: "div.product-grid",
        fields: { key: ".product-condition__item-title", value: ".product-condition__item-value" },
      },
      conditionChecks: {
        each: ".product-condition__overview-item",
        in: "div.product-grid",
        fields: { key: ".product-condition__overview-title", value: ".product-condition__overview-value" },
      },
    },
  },
  variables: z.object({ slug: z.string().regex(/^\d+-[^/]+$/) }),
  response: z.object({
    product: z.object({
      name: z.string().min(1),
      description: z.string().nullable().optional(),
      sku: z.string().min(1),
      brand: z.object({ name: z.string().nullable().optional() }).nullable().optional(),
      model: z.string().nullable().optional(),
      url: z.string().min(1),
      offers: z.object({
        price: z.string().nullable().optional(),
        availability: z.string().nullable().optional(),
        itemCondition: z.string().nullable().optional(),
        priceValidUntil: z.string().nullable().optional(),
      }),
    }),
    breadcrumbs: z.object({ itemListElement: z.array(z.object({ name: z.string(), item: z.object({ "@id": z.string() }) })) }).nullable(),
    images: z.array(z.string()),
    place: z.string().nullable(),
    start: z.string().nullable(),
    sellerKind: z.string().nullable(),
    highlights: z.array(pair),
    specs: z.array(pair),
    conditionNotes: z.array(pair),
    conditionChecks: z.array(pair),
  }),
  needs: {
    slug: { from: "GET /auction/", pick: (r) => /\/auction\/product\/([^/]+)\//.exec(r.listings[0]?.href ?? "")?.[1] },
  },
});
