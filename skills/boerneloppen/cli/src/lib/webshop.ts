// What every webshop listing page (/webshop, /webshop/<category>, /webshop/<category>/<subcategory>) carries,
// shared by the three Operations that read them, and the conversions the commands share.
import { z } from "zod";
import type { HtmlFields } from "../runtime/html";

export const ORIGIN = "https://www.boerneloppen.dk";

/** The product grid (20 cards a page, data-has-next says whether another page follows) and the category filter's links. */
export const listingFields: HtmlFields = {
  products: {
    each: "a.webshop__product",
    in: "#js-webshop-grid", // on the page even when a search finds nothing
    fields: {
      id: { css: ":scope", attr: "data-product-id" },
      href: { css: ":scope", attr: "href" },
      title: "p.webshop__product-name",
      // "Vanløse - Stand 202": the store, then the stand. Only the store is printed.
      location: "p.webshop__product-location",
      price: "span.webshop__product-price",
      image: { css: ".webshop__product-image img", attr: "src" },
    },
  },
  hasNext: { css: "#js-webshop-grid", attr: "data-has-next" },
  // Both filter dropdowns: the top categories, and on a category page also its subcategories.
  filterLinks: {
    each: "a.js-webshop-filter-link",
    in: "div.js-webshop-filter",
    fields: { name: ":scope", href: { css: ":scope", attr: "href" } },
  },
};

export const listingResponse = z.object({
  products: z.array(
    z.object({
      id: z.string().regex(/^\d+$/),
      href: z.string().min(1),
      title: z.string().min(1),
      location: z.string().nullable(),
      price: z.string().min(1),
      image: z.string().nullable(),
    }),
  ),
  hasNext: z.string().min(1),
  filterLinks: z.array(z.object({ name: z.string().min(1), href: z.string().min(1) })).min(1),
});

export type Listing = z.infer<typeof listingResponse>;

/** "1.250,00 kr." → 1250, "213,75 kr." → 213.75; null when the text holds no amount. */
export function kroner(text: string | null): number | null {
  const m = text && /(\d[\d.]*)(?:,(\d+))?\s*kr/.exec(text);
  return m ? Number(`${m[1]!.replace(/\./g, "")}.${m[2] ?? "0"}`) : null;
}

/** "Vanløse - Stand 202" → "Vanløse": the store's town. The stand number is left out (it points at one renter's stand). */
export function store(text: string | null): string | null {
  return text?.split(/\s+-\s+Stand\b/)[0]?.trim() || null;
}

export function absolute(href: string): string {
  return new URL(href, ORIGIN).href;
}

/** The categories a filter dropdown links to under `parent` ("" for the top level): id = the path after /webshop/. */
export function categoriesUnder(links: Listing["filterLinks"], parent: string) {
  const prefix = parent ? `/webshop/${parent}/` : "/webshop/";
  const seen = new Map<string, string>();
  for (const l of links) {
    const path = new URL(l.href, ORIGIN).pathname;
    if (!path.startsWith(prefix)) continue;
    const rest = path.slice(prefix.length);
    if (!rest || rest.includes("/")) continue;
    if (!seen.has(rest)) seen.set(rest, l.name);
  }
  return [...seen].map(([slug, name]) => ({ id: parent ? `${parent}/${slug}` : slug, name, parentId: parent || null, count: null }));
}
