// Shared by the list Operations and the commands: the card markup of Klaravik's auction lists, and how a card
// becomes the shared listing shape.
import { z } from "zod";
import type { HtmlFields } from "../runtime/html";

export const SITE = "klaravik";
export const ORIGIN = "https://www.klaravik.dk";
/** Klaravik's own page size (setperpage's default). */
export const PAGE_SIZE = 60;

/** Every auction list page (open or ended, with or without a category) has the same cards and scripts. */
export const listFields: HtmlFields = {
  // `window.objectsInList = 83;` holds the filtered total; the header's "N auktioner" ignores the region and reserve filters.
  totalScript: 'script:contains("window.objectsInList")',
  listings: {
    each: "#listing_wrapper article.product_card",
    in: "div.topbar_full", // on the page also when nothing matched (a stray </div> can close .page-container before the list)
    fields: {
      cardId: { css: ":scope", attr: "id" },
      cardClass: { css: ":scope", attr: "class" },
      href: { css: "a", attr: "href" },
      title: "p.product_card__title",
      image: { css: "div.product_card__listing_img img", attr: "src" },
      place: "p.product_card__info-text",
      bid: "p.product_card__current-bid",
      bids: "div.product_card__no-of-bids p",
      start: { css: "[data-auction-start]", attr: "data-auction-start" },
    },
  },
  // `const prodObjects = [{ id, timeLeft, auctionEnd }]`: each card's end time as a unix time, on open and ended lists.
  ends: { css: "script", jsVar: "prodObjects" },
};

export const listResponse = z.object({
  totalScript: z.string().min(1),
  listings: z.array(
    z.object({
      cardId: z.string().regex(/^product_card--\d+$/),
      cardClass: z.string(),
      href: z.string().min(1),
      title: z.string().min(1),
      image: z.string().nullable(),
      place: z.string().nullable(),
      bid: z.string().nullable(),
      bids: z.string().nullable(),
      start: z.string().nullable(),
    }),
  ),
  ends: z.array(z.object({ id: z.number(), auctionEnd: z.number().nullable().optional() })),
});
export type ListPage = z.infer<typeof listResponse>;

/** The query every list page takes. */
export const listVariables = {
  searchtext: z.string().optional(),
  setsortflag: z.string().optional(),
  curpage: z.string().optional(),
};

/** "78.000 DKK" → 78000; null without an amount. */
export function kroner(text: string | null): number | null {
  const m = text && /(\d[\d.]*)(?:,\d+)?\s*DKK/.exec(text);
  return m ? Number(m[1]!.replace(/\./g, "")) : null;
}

/** "product_card--reserve-reached product_card--ended" → "reached". */
function reserve(cardClass: string): "none" | "reached" | "not-reached" | null {
  const m = /product_card--reserve-(none|reached|not-reached)\b/.exec(cardClass);
  return (m?.[1] as "none" | "reached" | "not-reached" | undefined) ?? null;
}

/** The total the page's script states (`window.objectsInList = 83`). */
export function pageTotal(page: ListPage): number | null {
  const m = /window\.objectsInList\s*=\s*(\d+)/.exec(page.totalScript);
  return m ? Number(m[1]) : null;
}

export function toListings(page: ListPage) {
  const ends = new Map(page.ends.map((e) => [String(e.id), e.auctionEnd ?? null]));
  const seen = new Set<string>();
  const out = [];
  for (const c of page.listings) {
    const id = c.cardId.replace("product_card--", "");
    if (seen.has(id)) continue;
    seen.add(id);
    const end = ends.get(id);
    const bids = c.bids === null ? NaN : Number(c.bids.trim());
    out.push({
      id,
      url: new URL(c.href, ORIGIN).href,
      title: c.title,
      priceDKK: kroner(c.bid),
      location: c.place,
      publishedAt: c.start,
      imageUrl: c.image,
      condition: null,
      sellerType: "business" as const,
      shipping: null,
      endsAt: end ? new Date(end * 1000).toISOString() : null,
      bids: Number.isFinite(bids) ? bids : null,
      reserve: reserve(c.cardClass),
    });
  }
  return out;
}

/** The category tree every page embeds (`window.cachedCategories`), three levels deep. */
const leaf = z.object({ url: z.string().min(1), name: z.string().min(1), numberOfProducts: z.number().nullable(), showOnlyInParent: z.boolean() });
const mid = leaf.extend({ children: z.array(leaf).optional() });
const top = leaf.extend({ children: z.array(mid).optional() });
export const categoryTree = z.array(top).min(1);
export type CategoryNode = z.infer<typeof leaf> & { children?: CategoryNode[] };

/** Every category with its parent's id, the site's own "showOnlyInParent" duplicates left out. */
export function flatCategories(tree: CategoryNode[], parentId: string | null = null): { id: string; name: string; parentId: string | null; count: number | null }[] {
  return tree
    .filter((c) => !c.showOnlyInParent)
    .flatMap((c) => [{ id: c.url, name: c.name, parentId, count: c.numberOfProducts }, ...flatCategories(c.children ?? [], c.url)]);
}

/** The regions setcountyflag[] takes: countiesList's codes without their leading 0. */
export const REGIONS = { hovedstaden: "1", sjaelland: "32", syddanmark: "50", midtjylland: "73", nordjylland: "93" } as const;

export const SORT = { newest: "2", "price-asc": "3", "price-desc": "4", "ending-soon": "1" } as const;
