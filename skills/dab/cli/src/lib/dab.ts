// Shared by the Operations and commands: the lot card and lot page selectors, links, prices and dates.
import { z } from "zod";

export const SITE = "dab";
export const WWW = "https://www.auktionshuset.dk";

/** A path the site gives (/auktioner/<auction>/lots/<n>/<slug>) as an absolute link. */
export const absolute = (path: string) => new URL(path, WWW).toString();

/** A Danish amount ("1.250,00") in whole kroner; null when there is none. */
export function kroner(text: string | null | undefined): number | null {
  const s = (text ?? "").replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n) : null;
}

/** data-ends-epoch (milliseconds) as ISO 8601; null when it is missing or no number. */
export function endsAt(epoch: string | null | undefined): string | null {
  const n = Number(epoch);
  return epoch && Number.isFinite(n) && n > 0 ? new Date(n).toISOString() : null;
}

/** The lot hash the site keys a lot by (the card's id, /lot/<hash>). */
export const LOT_ID = /^[A-Za-z0-9]{10}$/;

/** A category id as `category list` prints it: the slug under /kategorier/. */
export const CATEGORY_ID = /^[a-z0-9-]+$/;

/** A category link (/kategorier/<slug>) as its id. */
export const categoryId = (href: string) => href.replace(/^.*\/kategorier\//, "").replace(/[/?#].*$/, "");

/** The four regions the category pages filter on, by the hash ids of their form inputs. */
export const REGIONS = {
  nordjylland: "w3OmpOjkLx",
  midtjylland: "RVz0ALE6Wr",
  soenderjylland: "M15jaL0J2l",
  sjaelland: "lyr0boj4d8",
} as const;

/** What one lot card (li.lot-item) carries, on a category page and on an auction page alike. */
export const lotCards = {
  each: "li.lot-item",
  in: "ul.lot-list", // on the page even when no lot matches
  fields: {
    id: { css: ":scope", attr: "id" },
    classes: { css: ":scope", attr: "class" },
    endsEpoch: { css: ":scope", attr: "data-ends-epoch" },
    href: { css: "a[href*='/lots/']", attr: "href" },
    title: "h3 > span:first-child",
    imageUrl: { css: "img", attr: "src" },
    bid: ".bid-amount",
    total: ".bid-amount-total",
  },
} as const;

/** The page around the cards: "53 lots", and the link to the next page when there is one. */
export const listPage = {
  count: "div.result",
  next: { css: "a[rel=next]", attr: "href" },
  lots: lotCards,
} as const;

export const listResponse = z.object({
  count: z.string().nullable(),
  next: z.string().nullable(),
  lots: z.array(
    z.object({
      id: z.string().min(1),
      classes: z.string().nullable(),
      endsEpoch: z.string().nullable(),
      href: z.string().min(1),
      title: z.string().min(1),
      imageUrl: z.string().nullable(),
      bid: z.string().nullable(), // closed lots show none
      total: z.string().nullable(),
    }),
  ),
});

type Card = z.output<typeof listResponse>["lots"][number];

/** A lot card as the shared listing shape, plus the auction's end time and the total with fees. */
export const toListing = (c: Card) => {
  const bid = kroner(c.bid);
  const total = kroner(c.total);
  return {
    id: c.id,
    url: absolute(c.href),
    title: c.title,
    priceDKK: bid && bid > 0 ? bid : null, // 0,00 means no bid yet
    location: null,
    publishedAt: null,
    imageUrl: c.imageUrl,
    condition: null,
    sellerType: "business" as const, // estates and companies sell here, never private people
    // An auction that ships says "fragt muligt" in its title, so in its slug; the others are pickup only, or unknown
    shipping: /-fragt-muligt(-|\/|$)/.test(c.href) ? true : null,
    endsAt: endsAt(c.endsEpoch),
    totalDKK: total && total > 0 ? total : null,
    closed: /\bitem-closed\b/.test(c.classes ?? ""),
  };
};

/** "53 lots" (or "1.234 lots") as a number. */
export const lotCount = (text: string | null) => {
  const m = text?.match(/([\d.]+)\s*lots?/i);
  return m ? Number(m[1].replace(/\./g, "")) : null;
};

/** One lot's page, reached by /lot/<hash> (a redirect) or by its own path. */
export const lotPage = {
  pageUrl: { css: 'meta[property="og:url"]', attr: "content" },
  id: { css: "div.single-lot", attr: "id" },
  classes: { css: "div.single-lot", attr: "class" },
  endsEpoch: { css: "div.single-lot", attr: "data-ends-epoch" },
  heading: "h1",
  description: { css: "div.single-lot div.prosa", lines: true },
  images: { css: "div.single-lot a[data-fancybox]", attr: "href", all: true },
  bid: "div.single-lot span.bid-amount",
  total: "div.single-lot span.bid-amount-total",
  auction: { css: 'img[src^="/maps/"]', attr: "alt" },
  // Auktionsadresse, Auktionen slutter, Eftersyn, Udlevering (and Kontakt, which the command drops), paired by order
  infoLabels: { css: "div.dropdown-body div.py-6 > p.opacity-75", all: true },
  infoValues: { css: "div.dropdown-body div.py-6 > p.font-heading", all: true },
  // Shipping, forklift and pallet jack, as the icons' titles say them
  facilities: { css: "div.single-lot div[title]", attr: "title", all: true },
} as const;

export const lotResponse = z.object({
  pageUrl: z.string().nullable(),
  // The rest is null on the lot list a made-up id redirects to; the command then ends as input.
  id: z.string().nullable(),
  classes: z.string().nullable(),
  endsEpoch: z.string().nullable(),
  heading: z.string().nullable(),
  description: z.array(z.string()).nullable(),
  images: z.array(z.string()),
  bid: z.string().nullable(),
  total: z.string().nullable(),
  auction: z.string().nullable(),
  infoLabels: z.array(z.string()),
  infoValues: z.array(z.string()),
  facilities: z.array(z.string()),
});
