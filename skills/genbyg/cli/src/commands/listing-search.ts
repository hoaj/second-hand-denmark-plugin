import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import searchListings from "../operations/searchListings";
import loadCategory1 from "../operations/loadCategory1";
import loadCategory2 from "../operations/loadCategory2";
import loadCategory3 from "../operations/loadCategory3";
import loadCategory4 from "../operations/loadCategory4";
import getHome from "../operations/getHome";
import getCategoryMenu from "../operations/getCategoryMenu";
import { categoryId, segmentVars, SITE, toListing, type Listing } from "../lib/genbyg";
import { treeOf } from "../lib/categories";
import type { Card } from "../lib/cards";

const SEARCH_PAGE = 24; // cards a page on /rest/search
const CATEGORY_PAGE = 12; // cards a page in a category's list
// A leaf category with a product list (the depth-3 load Contract's own example), to tell a guide page's 404 from Drift.
const PRODUCT_CATEGORY = ["doere-vinduer", "brugte-doere", "dobbeltdoere"];
const loadByDepth = [loadCategory1, loadCategory2, loadCategory3, loadCategory4];
// The site's sorting values: 0 its default, 1/2 price up/down (categories only), 4 newest first.
const CATEGORY_SORT = { relevance: "0", newest: "4", "price-asc": "1", "price-desc": "2" } as const;
const SEARCH_SORT = { relevance: "0", newest: "4", "price-asc": "0", "price-desc": "0" } as const;
const cm = (n: number | undefined) => (n === undefined ? "" : String(n));

const listing = z.object({
  id: z.string().min(1),
  url: z.string().min(1),
  title: z.string().min(1),
  priceDKK: z.number().nullable(),
  location: z.string().nullable(),
  publishedAt: z.string().nullable(),
  imageUrl: z.string().nullable(),
  condition: z.string().nullable(),
  sellerType: z.enum(["private", "business"]).nullable(),
  shipping: z.boolean().nullable(),
});

export default defineCommand({
  name: "listing search",
  summary:
    "Search Genbyg's reclaimed building materials by text or category, with size filters. Price limits apply within the page, and a price sort without --category sorts the page",
  args: z.object({
    query: z.string().min(1).optional().describe("free text, or a product number (Varenr.); needed unless --category is given"),
    category: z.string().min(1).optional().describe("a leaf category id from `category list` (doere-vinduer/brugte-doere/dobbeltdoere)"),
    minPrice: z.number().nonnegative().optional().describe("lowest price in DKK; applied to the page's listings, the site has no price filter"),
    maxPrice: z.number().nonnegative().optional().describe("highest price in DKK; applied to the page's listings, the site has no price filter"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.number().int().positive().default(1).describe("page number, from 1: 24 listings a page for a text search, 12 for a category"),
    width: z.number().positive().optional().describe("width in cm; the site matches about ±10 cm"),
    height: z.number().positive().optional().describe("height in cm; the site matches about ±10 cm"),
    thickness: z.number().positive().optional().describe("thickness in cm; the site matches about ±10 cm"),
  }),
  uses: [searchListings, ...loadByDepth, getHome, getCategoryMenu],
  output: z.object({
    site: z.string().min(1),
    total: z.number().nullable(),
    page: z.number().int().positive(),
    hasMore: z.boolean(),
    listings: z.array(listing),
  }),
  run: async (args, { call }) => {
    if (args.query === undefined && args.category === undefined) inputFailure("Give --query, --category or both.");
    const category = args.category === undefined ? undefined : categoryId(args.category);
    let cards: Card[];
    let total: number | null;
    let hasMore: boolean;
    let sortedBySite = true;

    if (args.query !== undefined) {
      // Free text: the site's search, over every category. A --category then keeps the page's listings in it.
      const r = await call(searchListings, {
        q: args.query,
        specWidth: cm(args.width),
        specHeight: cm(args.height),
        specThickness: cm(args.thickness),
        sorting: SEARCH_SORT[args.sort],
        page: String(args.page),
      });
      total = Number(r.total);
      hasMore = args.page * SEARCH_PAGE < total;
      cards = r.items;
      sortedBySite = args.sort === "relevance" || args.sort === "newest";
      if (category !== undefined) {
        cards = cards.filter((c) => c.url.replace(/^\/+/, "").startsWith(`${category}/`));
        total = null;
      }
    } else {
      // A category alone: its own list, which only a leaf category has.
      const tree = await treeOf(category!, { home: () => call(getHome, {}), menu: (c1) => call(getCategoryMenu, { c1 }) }, inputFailure);
      const children = tree.filter((c) => c.parentId === category);
      const segments = category!.split("/");
      if (children.length > 0 || segments.length < 2 || segments.length > 4)
        inputFailure(`--category ${category} has subcategories and no list of its own: pick one from \`category list --parent ${category}\`.`);
      const load = (path: string[], page: number) =>
        call(loadByDepth[path.length - 1]! as typeof loadCategory4, {
          ...(segmentVars(path) as { c1: string; c2: string; c3: string; c4: string }),
          page: String(page),
          width: cm(args.width),
          height: cm(args.height),
          thickness: cm(args.thickness),
          sorting: CATEGORY_SORT[args.sort],
        });
      let r: Awaited<ReturnType<typeof load>>;
      try {
        r = await load(segments, args.page);
      } catch (e) {
        // Some menu entries are guide pages (a service, a buying guide) without a product list: their load answers 404.
        // A known product category that still loads tells such a page from the site dropping the request (Drift).
        if (!(e instanceof Failure && e.kind === "drift" && e.fingerprint?.endsWith(":http::404"))) throw e;
        await load(PRODUCT_CATEGORY, 1);
        inputFailure(`--category ${category} is a guide page with no product list: pick another from \`category list\`.`);
      }
      // The site's total and total_pages count more than it serves, so the total is unknown and only a full page can have a next one.
      total = null;
      hasMore = r.items.length === CATEGORY_PAGE && args.page < Number(r.totalPages);
      cards = r.items;
    }

    const seen = new Set<string>();
    let listings: Listing[] = cards.map(toListing).filter((l) => !seen.has(l.id) && seen.add(l.id));
    const { minPrice, maxPrice } = args;
    if (minPrice !== undefined || maxPrice !== undefined) {
      listings = listings.filter((l) => l.priceDKK !== null && (minPrice === undefined || l.priceDKK >= minPrice) && (maxPrice === undefined || l.priceDKK <= maxPrice));
      total = null;
    }
    if (!sortedBySite) {
      const dir = args.sort === "price-asc" ? 1 : -1;
      listings.sort((a, b) => (a.priceDKK === null ? 1 : b.priceDKK === null ? -1 : (a.priceDKK - b.priceDKK) * dir));
    }
    return { site: SITE, total, page: args.page, hasMore, listings };
  },
});
