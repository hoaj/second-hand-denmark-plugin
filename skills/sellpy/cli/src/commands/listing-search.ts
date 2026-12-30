import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchItems from "../operations/searchItems";
import { BASE_FILTER, facet, INDEX, iso, kroner, levelOf, MAX_LEVEL, QUIET, sellerType, title, url } from "../lib/sellpy";

const PER_PAGE = 40;
// Algolia stops at 2400 hits per query: 60 pages of 40.
const MAX_PAGE = 60;
const CONDITION = { new: "Nyt", "very-good": "Meget god", good: "God", acceptable: "Acceptabelt", poor: "Dårlig" } as const;
const kr = z.coerce.number().int().nonnegative();

export default defineCommand({
  name: "listing search",
  summary: "Search Sellpy's Danish second-hand shop by text, category, price, brand, size, colour, condition and segment; 40 listings a page",
  args: z.object({
    query: z.string().min(1).optional().describe("free text (optional when --category is given); broad, since Sellpy matches generated keywords too: narrow with --category"),
    category: z.string().min(1).optional().describe("a category path as `category list` prints it in id (Kvinder > Tøj > Jakker & Overtøj)"),
    minPrice: kr.optional().describe("lowest price in whole kroner"),
    maxPrice: kr.optional().describe("highest price in whole kroner"),
    sort: z.enum(["relevance", "newest", "price-asc", "price-desc"]).default("relevance").describe("relevance (default), newest, price-asc or price-desc"),
    page: z.coerce.number().int().min(1).max(MAX_PAGE).default(1).describe(`1-based page; Sellpy's search stops at page ${MAX_PAGE}`),
    brand: z.string().min(1).optional().describe("brand, as Sellpy spells it (Tommy Hilfiger, IKEA); any case"),
    size: z.string().min(1).optional().describe("size code: WMN-INT-M, MEN-INT-L, WMN-EU-38, SHOES-EU-39, CHILD-CM-104, ONE SIZE"),
    color: z.string().min(1).optional().describe("colour in Danish (Sort, Hvid, Blå, Grøn)"),
    condition: z.enum(["new", "very-good", "good", "acceptable", "poor"]).optional().describe("new (Nyt), very-good (Meget god), good (God), acceptable (Acceptabelt) or poor (Dårlig)"),
    segment: z.enum(["women", "men", "children", "unisex", "things"]).optional().describe("women, men, children, unisex or things (home, media, toys)"),
  }),
  uses: [searchItems],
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
    if (args.minPrice !== undefined && args.maxPrice !== undefined && args.minPrice > args.maxPrice) inputFailure("--min-price is above --max-price.");
    if (args.category && levelOf(args.category) > MAX_LEVEL) inputFailure("--category takes a path as `category list` prints it, at most four levels deep.");
    const facetFilters: string[][] = [];
    const categoryFilter = args.category && [facet(`categories.lvl${levelOf(args.category)}`, args.category)];
    if (categoryFilter) facetFilters.push(categoryFilter);
    if (args.brand) facetFilters.push([facet("metadata.brand", args.brand)]);
    if (args.size) facetFilters.push([facet("metadata.size", args.size)]);
    if (args.color) facetFilters.push([facet("metadata.color", args.color)]);
    if (args.condition) facetFilters.push([facet("metadata.condition", CONDITION[args.condition])]);
    if (args.segment) facetFilters.push([facet("segment", args.segment)]);
    const numericFilters: string[] = [];
    // price_DK is in øre.
    if (args.minPrice !== undefined) numericFilters.push(`price_DK.amount >= ${args.minPrice * 100}`);
    if (args.maxPrice !== undefined) numericFilters.push(`price_DK.amount <= ${args.maxPrice * 100}`);
    const r = await call(searchItems, {
      requests: [
        {
          indexName: INDEX[args.sort],
          query: args.query ?? "",
          page: args.page - 1,
          hitsPerPage: PER_PAGE,
          filters: BASE_FILTER,
          ...(facetFilters.length > 0 && { facetFilters }),
          ...(numericFilters.length > 0 && { numericFilters }),
          ...QUIET,
        },
      ],
    });
    const res = r.results[0]!;
    // An unknown category gives 0 hits silently: ask for that category alone before calling it a typo.
    if (res.nbHits === 0 && categoryFilter) {
      const alone = await call(searchItems, { requests: [{ indexName: INDEX.relevance, query: "", page: 0, hitsPerPage: 0, filters: BASE_FILTER, facetFilters: [categoryFilter], ...QUIET }] });
      if (alone.results[0]!.nbHits === 0) inputFailure("No category with that --category path: run `category list`.");
    }
    const seen = new Set<string>();
    const listings = res.hits
      .filter((h) => !seen.has(h.objectID) && seen.add(h.objectID))
      .map((h) => ({
        id: h.objectID,
        url: url(h.objectID),
        title: title(h),
        priceDKK: kroner(h.price_DK),
        location: null,
        publishedAt: iso(h.saleStartedAt),
        imageUrl: h.images?.[0] ?? null,
        condition: h.metadata.condition ?? null,
        sellerType: sellerType(h),
        shipping: true,
      }))
      .filter((l) => l.title !== "");
    // nbHits and nbPages are estimates for free text (exhaustiveNbHits false), well above the real count: a short page is the last.
    return { site: "sellpy", total: res.nbHits, page: args.page, hasMore: res.hits.length === PER_PAGE && args.page < res.nbPages, listings };
  },
});
