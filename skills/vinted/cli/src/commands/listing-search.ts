import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchItems from "../operations/searchItems";
import listFilterOptions from "../operations/listFilterOptions";
import { SITE, absolute } from "../lib/vinted";

const SORT = { relevance: "relevance", newest: "newest_first", "price-asc": "price_low_to_high", "price-desc": "price_high_to_low" } as const;
// Vinted's condition ("status") ids.
const CONDITION = { "new-with-tags": "6", new: "1", "very-good": "2", good: "3", satisfactory: "4" } as const;
const PER_PAGE = 24;
// Vinted reports at most 960 hits for any search (total_entries), and pages no further.
const CAP = 960;

const kroner = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search Vinted (vinted.dk, other countries' listings mixed in) by text, category, price, condition and brand; 24 listings a page, at most 960 hits",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given)"),
    category: z.string().optional().describe("a category id as `category list` prints it (1918 is Bolig)"),
    minPrice: kroner.optional().describe("lowest price in whole kroner"),
    maxPrice: kroner.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).max(CAP / PER_PAGE).default(1).describe(`1-based page; Vinted stops at page ${CAP / PER_PAGE}`),
    condition: z.enum(["new-with-tags", "new", "very-good", "good", "satisfactory"]).optional().describe("new-with-tags, new (without tags), very-good, good or satisfactory"),
    brand: z.string().min(1).optional().describe("a brand's name (as Vinted spells it, any case: Zara, H&M) or its Vinted brand id"),
  }),
  uses: [listFilterOptions, searchItems],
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
  run: async (args, { call }) => {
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
    const listings = r.items
      // Paid placements are left out, and a listing only once a page.
      .filter((i) => !i.promoted && !seen.has(i.id) && seen.add(i.id) && i.title.trim() !== "")
      .map((i) => {
        const price = i.price && i.price.currency_code === "DKK" ? Number(i.price.amount) : NaN;
        const condition = /artiklens stand: ([^,]+)/i.exec(i.item_box?.accessibility_label ?? "")?.[1]?.trim() ?? null;
        const business = i.user?.business;
        return {
          id: String(i.id),
          url: absolute(i.url),
          title: i.title.trim(),
          priceDKK: Number.isFinite(price) ? price : null,
          // Neither the search nor the listing says where the seller is: Vinted mixes in other countries' listings.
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
    const { current_page, total_entries, total_pages } = r.pagination;
    return {
      site: SITE,
      // At the cap the real count is unknown: more than 960.
      total: total_entries >= CAP ? null : total_entries,
      page: args.page,
      hasMore: current_page < total_pages,
      listings,
    };
  },
});
