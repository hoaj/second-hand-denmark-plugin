// The product card markup that both the search (POST /rest/search) and a category's list (POST <category>/load)
// answer: one div.product-list__item per product. Shared by their Contracts and by listing search.
import { z } from "zod";

export const cardFields = {
  url: { css: ":scope", attr: "data-product-url" },
  title: "h2.product-list__item__name",
  varenr: "span.product-list__item__id",
  price: "span.product-list__item__price__current",
  image: { css: "[data-original-imagepath]", attr: "data-original-imagepath" },
} as const;

export const card = z.object({
  url: z.string().min(1),
  title: z.string().min(1),
  varenr: z.string().nullable(),
  price: z.string().nullable(),
  image: z.string().nullable(),
});
export type Card = z.infer<typeof card>;

/**
 * The cards' HTML in a category's load answer (`data`). Past the last page with cards the site still answers 200,
 * with only its "Vent venligst" loader in `data` (its total and total_pages count more than it serves): no cards,
 * so it becomes the no-results box.
 */
export function loadedCards(data: string): string {
  return /product-list|no-results/.test(data) || !data.includes("js-loader") ? data : `<div class="no-results"></div>`;
}
