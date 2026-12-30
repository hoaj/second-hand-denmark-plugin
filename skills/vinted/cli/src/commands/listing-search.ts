import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import searchItems from "../operations/searchItems";
import listFilterOptions from "../operations/listFilterOptions";
import getItem from "../operations/getItem";
import { SITE, absolute } from "../lib/vinted";

const SORT = { relevance: "relevance", newest: "newest_first", "price-asc": "price_low_to_high", "price-desc": "price_high_to_low" } as const;
// Vinted's condition ("status") ids.
const CONDITION = { "new-with-tags": "6", new: "1", "very-good": "2", good: "3", satisfactory: "4" } as const;
// Vinted mixes other countries' listings into every search, and only a listing's own page tells where the seller is
// (its currency: DKK only for a seller in Denmark). So each listing that may be Danish costs one item page, and
// www.vinted.dk answers about 15 of those in a burst: a page of 12 keeps a search under that.
const PER_PAGE = 12;
// Vinted reports at most 960 hits for any search (total_entries), and pages no further.
const CAP = 960;
/** 1 to 2 s between two item pages, so a page's checks are spread out rather than one burst (a test sets it to nothing). */
export const itemPause = { wait: (): Promise<void> => Bun.sleep(1000 + Math.random() * 1000) };

const kroner = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search Vinted (vinted.dk) by text, category, price, condition, brand and seller type, sellers in Denmark only; up to 12 listings a page",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given)"),
    category: z.string().optional().describe("a category id as `category list` prints it (1918 is Bolig)"),
    minPrice: kroner.optional().describe("lowest price in whole kroner"),
    maxPrice: kroner.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).max(CAP / PER_PAGE).default(1).describe(`1-based page; Vinted stops at page ${CAP / PER_PAGE}`),
    condition: z.enum(["new-with-tags", "new", "very-good", "good", "satisfactory"]).optional().describe("new-with-tags, new (without tags), very-good, good or satisfactory"),
    brand: z.string().min(1).optional().describe("a brand's name (as Vinted spells it, any case: Zara, H&M) or its Vinted brand id"),
    seller: z.enum(["private", "business", "all"]).default("private").describe("private (default), business (Vinted Pro) or all"),
  }),
  uses: [listFilterOptions, searchItems, getItem],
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
  }),
  run: async (args, { call, note }) => {
    if (!args.query && !args.category) inputFailure("Give --query, --category or both.");
    if (args.category && !/^\d+$/.test(args.category)) inputFailure("--category takes a number as `category list` prints it, such as 1918.");
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    let brand = args.brand;
    if (brand && !/^\d+$/.test(brand)) {
      // A name: the brands Vinted offers for this search, matched by name.
      const { options } = await call(listFilterOptions, { filter_code: "brand", search_text: args.query, "attribute_ids[catalog]": args.category });
      const wanted = brand.toLowerCase();
      const hit = options.find((o) => o.title.toLowerCase() === wanted);
      if (!hit) {
        const near = options.filter((o) => o.title.toLowerCase().includes(wanted)).slice(0, 10).map((o) => o.title);
        inputFailure(`No brand named "${brand}" among this search's brands${near.length ? `; close: ${near.join(", ")}` : ""}. Check the spelling, or pass Vinted's brand id.`);
      }
      brand = hit.id;
    }
    const r = await call(searchItems, {
      search_text: args.query,
      page: String(args.page),
      per_page: String(PER_PAGE),
      order: SORT[args.sort],
      price_from: args.minPrice?.toString(),
      price_to: args.maxPrice?.toString(),
      currency: "DKK",
      "attribute_ids[catalog]": args.category,
      "attribute_ids[status]": args.condition && CONDITION[args.condition],
      "attribute_ids[brand]": brand,
    });
    const seen = new Set<number>();
    const candidates = r.items
      // Paid placements are left out, and a listing only once a page.
      .filter((i) => !i.promoted && !seen.has(i.id) && seen.add(i.id) && i.title.trim() !== "")
      .filter((i) => args.seller === "all" || i.user?.business === (args.seller === "business"))
      // Prices come converted to kroner. A listing priced in kroner shows its own price, whole kroner as Danish
      // sellers price; a converted one almost never lands on whole kroner. That only spares item pages: each one left is checked.
      .filter((i) => i.price?.currency_code === "DKK" && /\.00$/.test(i.price.amount));
    // One item page at a time, in the search's order, so a refusal stops the checking before more requests are spent on it.
    const danish: boolean[] = [];
    for (const i of candidates) {
      if (danish.length > 0) await itemPause.wait();
      try {
        danish.push((await call(getItem, { id: String(i.id) })).ld.offers.priceCurrency === "DKK");
      } catch (e) {
        // Sold or taken down since the search: left out.
        if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) {
          danish.push(false);
          continue;
        }
        if (!(e instanceof Failure && e.kind === "network" && /HTTP 429/.test(e.message))) throw e;
        // Vinted refuses item pages for about a minute after about 15. The listings already checked as Danish are kept and the
        // rest left out (none is let through unchecked); with none kept, the page would look empty, so it fails instead.
        const wait = "Vinted answers about 15 listing pages, then refuses for about a minute: wait about a minute, then run this page again.";
        if (!danish.some(Boolean)) throw new Failure("network", `${e.message} ${wait}`, e.details);
        note(`listing search: ${candidates.length - danish.length} of ${candidates.length} listings on this page were not checked and are left out (HTTP 429). ${wait}`);
        break;
      }
    }
    const listings = candidates
      .filter((_, n) => danish[n])
      .map((i) => {
        const price = i.price && i.price.currency_code === "DKK" ? Number(i.price.amount) : NaN;
        const condition = /artiklens stand: ([^,]+)/i.exec(i.item_box?.accessibility_label ?? "")?.[1]?.trim() ?? null;
        const business = i.user?.business;
        return {
          id: String(i.id),
          url: absolute(i.url),
          title: i.title.trim(),
          priceDKK: Number.isFinite(price) ? price : null,
          // Only that the seller is in Denmark: neither the search nor the listing names a place.
          location: null,
          // The search carries no date.
          publishedAt: null,
          imageUrl: i.photo?.url ?? null,
          condition,
          sellerType: business === true ? ("business" as const) : business === false ? ("private" as const) : null,
          // Most listings ship, but some are pick-up only, and the search does not say which.
          shipping: null,
        };
      });
    const { current_page, total_pages } = r.pagination;
    return {
      site: SITE,
      // Vinted counts other countries' listings too: how many are Danish is unknown.
      total: null,
      page: args.page,
      hasMore: current_page < total_pages,
      listings,
    };
  },
});
