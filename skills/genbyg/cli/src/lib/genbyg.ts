// Shared helpers for the genbyg commands: prices, product paths and category ids.
import type { Card } from "./cards";

export const SITE = "genbyg";
export const ORIGIN = "https://genbyg.dk";

/** "Nu: 2.400,00 pr. stk", "Pris: 16.000,00" → 2400, 16000; null when the text holds no Danish amount. */
export function parsePrice(text: string | null | undefined): number | null {
  const m = text?.match(/(\d{1,3}(?:\.\d{3})*|\d+)(?:,(\d{1,2}))?/);
  if (!m) return null;
  const n = Number(m[1]!.replace(/\./g, "") + (m[2] ? `.${m[2]}` : ""));
  return Number.isFinite(n) ? n : null;
}

/** A category id as `category list` prints it ("doere-vinduer/brugte-doere/dobbeltdoere") from an id, a path or a URL. */
export function categoryId(input: string): string {
  let path = input.trim();
  if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  return path.split("/").filter(Boolean).join("/");
}

/** A product URL path "/<category, 1 to 4 segments>/<id>/<slug>" split into its parts; null when it is no product path. */
export function productPath(pathOrUrl: string): { category: string[]; id: string; slug: string } | null {
  let path = pathOrUrl.trim();
  if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
  const parts = path.split("/").filter(Boolean);
  if (parts.length < 3) return null;
  const slug = parts.at(-1)!;
  const id = parts.at(-2)!;
  if (!/^\d+$/.test(id)) return null;
  return { category: parts.slice(0, -2), id, slug };
}

/** The category path's segments as the Contracts' c1…c4 variables. */
export function segmentVars(segments: string[]): Record<string, string> {
  return Object.fromEntries(segments.map((s, i) => [`c${i + 1}`, s]));
}

export type Listing = {
  id: string;
  url: string;
  title: string;
  priceDKK: number | null;
  location: string | null;
  publishedAt: string | null;
  imageUrl: string | null;
  condition: string | null;
  sellerType: "private" | "business" | null;
  shipping: boolean | null;
};

// Genbyg is one business, with one warehouse (Amager Landevej, Kastrup) that ships across Denmark.
// Its cards show no location, condition or date.
export const WAREHOUSE = "Kastrup";

export function toListing(c: Card): Listing {
  const id = c.varenr?.match(/\d+/)?.[0] ?? productPath(c.url)?.id ?? c.url;
  return {
    id,
    url: new URL(c.url, ORIGIN).href,
    title: c.title,
    priceDKK: parsePrice(c.price),
    location: WAREHOUSE,
    publishedAt: null,
    imageUrl: c.image ? new URL(c.image, ORIGIN).href : null,
    condition: null,
    sellerType: "business",
    shipping: true,
  };
}
