// From captures/listing-show/GET-webshop-produkt-id.shape.json, which redirects to the product's own page
// (captures/listing-show/GET-webshop-id-id-id.shape.json). An id that names no listing (sold, its stand
// period over, or made up) is redirected to a webshop listing page instead: no Product, but a product grid.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const price = z.union([z.string().min(1), z.number()]);

// The first JSON-LD block: on a product page the Product, on a category page (where a gone id may land) an ItemList.
const product = z.object({
  "@type": z.string(),
  name: z.string().min(1).optional(),
  url: z.string().min(1).optional(),
  itemCondition: z.string().nullable().optional(),
  image: z.array(z.string()).optional(),
  offers: z.object({ price: price.nullable().optional(), availability: z.string().nullable().optional() }).nullable().optional(),
});

export default defineOperation({
  name: "GET /webshop/produkt/:id",
  effect: "read",
  rest: { method: "GET", path: "/webshop/produkt/:id" },
  html: {
    fields: {
      // On a product page the first JSON-LD block is the schema.org Product (the second, the breadcrumbs). Its
      // offers.seller is the store (a business), which the command never reads.
      product: { css: 'script[type="application/ld+json"]', json: true },
      // Title and description from the page: the JSON-LD escapes their HTML entities twice ("&amp;amp;").
      title: "h1.product-view__title",
      description: "p.product-view__description",
      location: "p.product-view__location",
      originalPrice: "span.product-view__price-original",
      expiry: "span.product-view__expiry",
      // "Kategori: Tøj › Flyverdragter", "Størrelse: 80": one row per detail the item has (none on a listing page).
      details: { css: "div.product-view__details-row", all: true },
      // Only on a webshop listing page: where the site sends an id it has no product for.
      grid: { css: "#js-webshop-grid", attr: "data-has-next" },
    },
  },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z
    .object({
      product: product.nullable(),
      title: z.string().min(1).nullable(),
      description: z.string().nullable(),
      location: z.string().nullable(),
      originalPrice: z.string().nullable(),
      expiry: z.string().nullable(),
      details: z.array(z.string().nullable()),
      grid: z.string().nullable(),
    })
    // A product page (its Product and title), or the listing page an unknown id lands on; anything else is Drift.
    .refine(
      (r) => (r.title !== null ? r.product?.["@type"] === "Product" && !!r.product.name && !!r.product.url : r.grid !== null),
      { message: "neither a product page (its title and schema.org Product) nor a webshop listing page" },
    ),
  needs: { id: { from: "GET /webshop", pick: (r) => r.products[0]?.id } },
});
