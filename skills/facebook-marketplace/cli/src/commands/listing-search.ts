import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import { SIGN_IN_WALL } from "../runtime/bot-wall";
import searchListings from "../operations/searchListings";
import { isCategory } from "../lib/categories";
import { DEFAULT_LOCATION, findPlace, inDenmark, isDanishListing, MAX_CENTRE_KM } from "../lib/places";
import { isoFromSeconds, kroner, listingUrl } from "../lib/relay";

const SORT = { relevance: undefined, newest: "creation_time_descend", "price-asc": "price_ascend", "price-desc": "price_descend" } as const;
const CONDITION = { new: "new", "used-like-new": "used_like_new", "used-good": "used_good", "used-fair": "used_fair" } as const;

/** Price bands in all (pages × band loads a page), cut where the first search's prices fall. */
const BANDS_PER_LOAD = 3;

const kr = z.coerce.number().int().nonnegative();

type Band = { min?: number; max?: number };

/** Up to `count` bands that together cover [from, to] (to undefined: open above), cut at log-spaced prices. */
function logBands(count: number, from: number, to?: number): Band[] {
  const base = Math.max(from, 50);
  const top = to ?? Math.max(10_000, base * 100);
  const cuts: number[] = [];
  for (let i = 1; i < count; i++) {
    const c = Math.round(base * (top / base) ** (i / count));
    if (c > (cuts[cuts.length - 1] ?? from) && c <= top) cuts.push(c);
  }
  return [from, ...cuts].map((s, i) => ({ min: s === 0 ? undefined : s, max: i < cuts.length ? cuts[i]! - 1 : to }));
}

/**
 * Price bands for the searches after the first, at most `count`, each one more ordinary search, none overlapping the
 * others. `prices` are the first search's. Sorted by relevance or newest, the bands cover [min, max] cut at those prices'
 * quantiles. Sorted by price, the first search already holds the cheapest (or dearest) listings: the bands cover the
 * range from the dearest (cheapest) price it showed on. When the prices give fewer than two cuts (all equal, or all free), the bands
 * are cut at log-spaced prices instead.
 */
export function priceBands(prices: number[], count: number, min?: number, max?: number, sort: string = "relevance"): Band[] {
  const lo = min ?? 0;
  const inRange = prices.filter((p) => p >= lo && (max === undefined || p <= max));
  // From the last price it showed on, not past it: more listings may share that price than it had room for (many free
  // ones at 0). The ones it showed come again and are dropped as repeats.
  if (sort === "price-asc" && inRange.length) return logBands(count, Math.max(...inRange), max);
  if (sort === "price-desc" && inRange.length) return logBands(count, lo, Math.min(...inRange));
  const sorted = inRange.filter((p) => p > lo).sort((a, b) => a - b);
  const cuts: number[] = [];
  for (let i = 1; i < count && sorted.length; i++) {
    const c = sorted[Math.floor((i * sorted.length) / count)]!;
    if (c > (cuts[cuts.length - 1] ?? lo)) cuts.push(c);
  }
  if (cuts.length < 2) {
    const bands = logBands(count, lo, max);
    return bands.length > 1 ? bands : []; // one band would be the first search again
  }
  const starts = [lo, ...cuts];
  return starts.map((s, i) => ({ min: s === 0 && min === undefined ? undefined : s, max: i < cuts.length ? cuts[i]! - 1 : max }));
}

/** A few seconds between two page loads, as a person would take. */
const pause = () => new Promise((r) => setTimeout(r, 3000 + Math.random() * 2000));

const isSignInWall = (e: unknown) => e instanceof Failure && e.kind === "network" && e.details.blocked === SIGN_IN_WALL;

export default defineCommand({
  name: "listing search",
  summary:
    "Search Facebook Marketplace near any Danish town or postcode by text, category, price, radius, condition and age; one run merges several ordinary searches (price bands) for up to ~100 listings, Danish ones only",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given)"),
    category: z.string().optional().describe("a category id as `category list` prints it (furniture, bicycles, electronics)"),
    minPrice: kr.optional().describe("lowest price in whole kroner"),
    maxPrice: kr.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).default(1).describe("1-based page: each page is another set of price bands (hasMore says whether one is left)"),
    location: z.string().min(1).optional().describe("a Danish town, village or postcode as `location list` prints it (default København; `Viby, Aarhus` when names repeat), or a Facebook city-page id"),
    radius: z.coerce.number().int().min(1).max(500).optional().describe("search radius in km around --location (Facebook's default 65); Facebook does not hold to it strictly"),
    condition: z.enum(["new", "used-like-new", "used-good", "used-fair"]).optional().describe("new, used-like-new, used-good or used-fair"),
    daysSinceListed: z.coerce.number().int().min(1).max(30).optional().describe("only listings from the last n days"),
    seller: z.enum(["private", "business", "all"]).default("all").describe("all (default and the only value Facebook supports: its search does not tell private sellers from businesses)"),
    maxLoads: z.coerce.number().int().min(1).max(10).default(5).describe("page loads per run, 1-10 (default 5): each gives up to 24 listings, a few seconds apart"),
  }),
  uses: [searchListings],
  output: z.object({
    site: z.string().min(1),
    total: z.number().nullable(),
    page: z.number().positive(),
    hasMore: z.boolean(),
    listings: z.array(
      z.object({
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
      }),
    ),
    note: z.string().optional(),
  }),
  run: async (args, { call, note }) => {
    if (!args.query && !args.category) inputFailure("Give --query, --category or both.");
    if (args.category && !isCategory(args.category)) inputFailure(`No category ${JSON.stringify(args.category)}: run \`category list\` to see the ids.`);
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.seller !== "all")
      inputFailure(
        "Facebook Marketplace's search does not tell private sellers from businesses (a dealer posts from a person's profile like anyone else), so only --seller all is possible here.",
      );
    const wanted = args.location ?? DEFAULT_LOCATION;
    let centre: string;
    let offKm = 0;
    if (/^\d{6,20}$/.test(wanted.trim())) centre = wanted.trim();
    else {
      const place = findPlace(wanted);
      if (!place) inputFailure(`No Danish place ${JSON.stringify(wanted)}: run \`location list --query <part of the name>\` and give a name or postcode it prints.`);
      if (place!.centre.km > MAX_CENTRE_KM)
        inputFailure(`Facebook shows a signed-out visitor no city page within ${MAX_CENTRE_KM} km of ${place!.name} (Anholt has none), so it cannot be searched from there.`);
      centre = place!.centre.id;
      offKm = place!.centre.km;
    }
    // The search is centred on the nearest Facebook city page: widen the radius by the distance to it.
    const radius = args.radius === undefined ? undefined : Math.min(500, args.radius + Math.ceil(offKm));
    const search = (band: Band) =>
      call(searchListings, {
        location: centre,
        section: args.category ?? "search",
        query: args.query,
        minPrice: band.min?.toString(),
        maxPrice: band.max?.toString(),
        sortBy: SORT[args.sort],
        radius: radius?.toString(),
        itemCondition: args.condition && CONDITION[args.condition],
        daysSinceListed: args.daysSinceListed?.toString(),
      });
    type Found = Awaited<ReturnType<typeof search>>["listings"];
    const seen = new Set<string>();
    const kept: Found = [];
    const keep = (found: Found, show: boolean) => {
      for (const l of found) {
        if (seen.has(l.id)) continue;
        seen.add(l.id);
        // Denmark only: a search near the border also shows Swedish and German listings.
        if (show && isDanishListing(l.location?.reverse_geocode)) kept.push(l);
      }
    };

    // The search as asked comes first: it is page 1's best answer, and its prices say where to cut the bands.
    const first = await search({ min: args.minPrice, max: args.maxPrice });
    // An id that is no Danish city page: Facebook centres the search elsewhere (San Francisco) without saying so.
    if (!inDenmark(first.centre)) inputFailure(`--location ${JSON.stringify(args.location)} is no Danish city on Facebook: run \`location list\` to see the places that work.`);
    keep(first.listings, args.page === 1);

    // Band searches a page: one load fewer than --max-loads on page 1 (the first search), as many on the next pages
    // (whose first search is only for cutting the bands); with --max-loads 1, page 1 is the first search alone and each
    // later page one band.
    const perPage = Math.max(1, args.maxLoads - 1);
    const offset = args.maxLoads === 1 ? 1 : 0;
    let pages = 1;
    let stopped: string | undefined;
    // A search that ran out (Facebook's "no results" after its matches) has nothing more to find in any band.
    if (!first.noResults) {
      const prices = first.listings.flatMap((l) => {
        const n = Number(l.listing_price?.amount);
        return Number.isFinite(n) ? [Math.round(n)] : [];
      });
      const bands = priceBands(prices, BANDS_PER_LOAD * perPage, args.minPrice, args.maxPrice, args.sort);
      const bandPages = Math.ceil(bands.length / perPage);
      pages = Math.max(1, offset + bandPages);
      // Page p takes every bandPages-th band, so each page spans the whole price range.
      const mine = args.page > offset ? bands.filter((_, i) => i % bandPages === args.page - 1 - offset) : [];
      for (const band of mine) {
        await pause();
        try {
          keep((await search(band)).listings, true);
        } catch (e) {
          if (!isSignInWall(e)) throw e;
          stopped = "Facebook showed its sign-in page part way through, as it does to a signed-out address that has asked much lately: these are the listings found before it. Try again in a few hours.";
          note(stopped);
          break;
        }
      }
    }

    const listings = kept.map((l) => ({
      id: l.id,
      url: listingUrl(l.id),
      title: l.marketplace_listing_title,
      priceDKK: kroner(l.listing_price?.amount, l.listing_price?.formatted_amount),
      location: l.location?.reverse_geocode?.city || null,
      publishedAt: isoFromSeconds(l.creation_time),
      imageUrl: l.primary_listing_photo?.image?.uri ?? null,
      condition: null, // only the listing's own page says (`listing show`)
      sellerType: null, // Facebook's search does not tell private sellers from businesses
      shipping: l.delivery_types ? l.delivery_types.some((t) => t.startsWith("SHIPPING")) : null,
    }));
    // The bands are searched one after another: put the merged set back in the order asked for.
    const price = (l: (typeof listings)[number], none: number) => l.priceDKK ?? none;
    if (args.sort === "price-asc") listings.sort((a, b) => price(a, Infinity) - price(b, Infinity));
    if (args.sort === "price-desc") listings.sort((a, b) => price(b, -Infinity) - price(a, -Infinity));
    if (args.sort === "newest") listings.sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""));
    return { site: "facebook-marketplace", total: null, page: args.page, hasMore: !!stopped || args.page < pages, listings, ...(stopped ? { note: stopped } : {}) };
  },
});
