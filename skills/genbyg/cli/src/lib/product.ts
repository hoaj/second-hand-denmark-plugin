// A product page's fields, shared by the getListing Contracts (one per category depth).
import { z } from "zod";

export const productFields = {
  // schema.org Product: name, description, image, sku, offers { price, availability, itemCondition }. Read as
  // text, not json: true, because Genbyg writes a description's line breaks into it raw, which is no JSON;
  // the text picker collapses them to spaces (so the description comes on one line), and the response parses it.
  jsonLd: 'script[type="application/ld+json"]',
  specs: {
    // Some products (a coat hook) have no specifications list: the product's own block is the container.
    each: "ul.product-details__specifications__list > li:not(.empty)",
    in: "div.product-details[data-category]",
    // Hængning is written twice, long and short: span.long holds the long one.
    fields: { long: "span.long", text: ":scope" },
  },
  images: { css: "div.js-product-slider [data-original-imagepath]", attr: "data-original-imagepath", all: true },
  // "1 stk Amager": the quantity in stock and where.
  stock: { css: "div.product-details__stock > div:not(.product-details__stock__status)", all: true },
} as const;

const price = z.union([z.string(), z.number()]);

const jsonText = z.string().transform((text, ctx) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    ctx.addIssue({ code: "custom", message: "the JSON-LD is no JSON" });
    return z.NEVER;
  }
});

export const productResponse = z.object({
  jsonLd: jsonText.pipe(z.object({
    name: z.string().min(1),
    sku: z.union([z.string(), z.number()]),
    description: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    offers: z.object({
      price: price.nullable().optional(),
      availability: z.string().nullable().optional(),
      itemCondition: z.string().nullable().optional(),
    }),
  })),
  specs: z.array(z.object({ long: z.string().nullable(), text: z.string().min(1) })),
  images: z.array(z.string().min(1)),
  stock: z.array(z.string()),
});
