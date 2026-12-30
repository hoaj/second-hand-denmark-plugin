// From captures/listing-search/GET-marketplace-location-search.shape.json and captures/category-list/
// GET-marketplace-location-category.shape.json: a search (`/marketplace/<city>/search?query=`) and a category
// (`/marketplace/<city>/<slug>?query=`) are the same page, whose HTML carries the first 24 results as Relay preloaded
// JSON (marketplace_search.feed_units) and the search's own variables (buyLocation, the centre Facebook used). A search
// that ran out ends its feed with a "no results" unit (noResults); page_info.has_next_page is true even then, and a feed
// of fewer than 24 can still have more. Signed out the page sends no request for more and a login dialog covers the
// rest, so the command gets more by running several such searches. Seller names and ids sit in the same JSON: the
// schema below never reads them. Each listing's reverse geocode (city, state, city page) tells whether it is in
// Denmark (lib/places.ts).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { valuesOf } from "../lib/relay";

const listing = z.object({
  id: z.string().regex(/^\d+$/),
  marketplace_listing_title: z.string().min(1),
  listing_price: z.object({ amount: z.string().nullable(), formatted_amount: z.string().nullable() }).nullable(),
  primary_listing_photo: z.object({ image: z.object({ uri: z.string() }).nullable() }).nullable().optional(),
  creation_time: z.number().nullable().optional(),
  location: z
    .object({
      reverse_geocode: z
        .object({
          city: z.string().nullable().optional(),
          state: z.string().nullable().optional(),
          city_page: z.object({ id: z.string().nullable().optional(), display_name: z.string().nullable().optional() }).nullable().optional(),
        })
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  delivery_types: z.array(z.string()).nullable().optional(),
});

const point = z.object({ latitude: z.number(), longitude: z.number() });

/** Feed units that are a listing for sale: a search's (POST) and a category's (LISTING). */
const LISTING_STORIES = new Set(["POST", "LISTING"]);

export default defineOperation({
  name: "GET /marketplace/:location/:section",
  effect: "read",
  rest: {
    method: "GET",
    path: "/marketplace/:location/:section",
    query: (v) => ({
      query: v.query,
      minPrice: v.minPrice,
      maxPrice: v.maxPrice,
      sortBy: v.sortBy,
      radius: v.radius,
      itemCondition: v.itemCondition,
      daysSinceListed: v.daysSinceListed,
    }),
  },
  html: { fields: { scripts: { css: 'script[type="application/json"]', all: true, json: true } } },
  variables: z.object({
    /** A Facebook city page's numeric id (lib/places.ts). */
    location: z.string().regex(/^\d+$/),
    /** "search", or a category slug (lib/categories.ts). */
    section: z.string().regex(/^[a-z]+$/),
    query: z.string().min(1).optional(),
    minPrice: z.string().regex(/^\d+$/).optional(),
    maxPrice: z.string().regex(/^\d+$/).optional(),
    sortBy: z.enum(["creation_time_descend", "price_ascend", "price_descend"]).optional(),
    radius: z.string().regex(/^\d+$/).optional(),
    itemCondition: z.string().regex(/^[a-z_,]+$/).optional(),
    daysSinceListed: z.string().regex(/^\d+$/).optional(),
  }),
  needs: { location: { value: "109653395718995" }, section: { value: "search" }, query: { value: "sofa" } },
  response: z.object({ scripts: z.array(z.unknown()).min(1) }).transform((v, ctx) => {
    const feeds = valuesOf(v.scripts, "feed_units");
    const centre = valuesOf(v.scripts, "buyLocation").map((p) => point.safeParse(p)).find((p) => p.success)?.data;
    if (!feeds.length || !centre) {
      ctx.addIssue({ code: "custom", path: [feeds.length ? "buyLocation" : "feed_units"], message: "the page no longer carries the search results where they are looked for" });
      return z.NEVER;
    }
    const edges = z.object({ edges: z.array(z.object({ node: z.record(z.string(), z.unknown()) })) }).safeParse(feeds[0]);
    if (!edges.success) {
      for (const issue of edges.error.issues) ctx.addIssue({ ...issue, path: ["feed_units", ...issue.path] } as never);
      return z.NEVER;
    }
    const listings: z.output<typeof listing>[] = [];
    let units = 0;
    for (const { node } of edges.data.edges) {
      // "No results" and what Facebook shows after it are near misses, not matches.
      if (node.story_type === "SERP_NO_RESULTS") return { listings, centre, noResults: true };
      if (!LISTING_STORIES.has(String(node.story_type)) || !node.listing) continue;
      units++;
      const parsed = listing.safeParse(node.listing);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, path: ["listings", listings.length, ...issue.path] } as never);
        return z.NEVER;
      }
      listings.push(parsed.data);
    }
    // A feed with units but no listing among them has changed its story types.
    if (edges.data.edges.length > 0 && units === 0) {
      ctx.addIssue({ code: "custom", path: ["feed_units", "edges", "node", "story_type"], message: "no feed unit is a listing" });
      return z.NEVER;
    }
    return { listings, centre, noResults: false };
  }),
});
