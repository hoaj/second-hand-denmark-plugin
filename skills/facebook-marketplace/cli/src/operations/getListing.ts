// From captures/listing-show/GET-marketplace-item-id.shape.json: the listing's page carries it as Relay preloaded JSON
// (MarketplacePDPContainerQuery: viewer.marketplace_product_details_page.target, split over several queries, the photos
// in one and the rest in another). An id that is no listing answers 200 with Facebook's error route and no listing.
// The seller's name, ids, pictures, ratings and join time sit in the same target: the schema below never reads them.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";
import { merged, routeName, valuesOf } from "../lib/relay";
import searchListings from "./searchListings";

const ERROR_ROUTE = "comet.fbweb.CometErrorRoute";

const detail = z.object({
  id: z.string().regex(/^\d+$/),
  marketplace_listing_title: z.string().min(1),
  listing_price: z.object({ amount: z.string().nullable(), currency: z.string().nullable() }).nullable(),
  redacted_description: z.object({ text: z.string().nullable() }).nullable().optional(),
  location_text: z.object({ text: z.string().nullable() }).nullable().optional(),
  /** The listing's Facebook city page: its id, or "copenhagen". */
  location_vanity_or_id: z.string().nullable().optional(),
  creation_time: z.number().nullable().optional(),
  listing_photos: z.array(z.object({ image: z.object({ uri: z.string() }).nullable() })),
  is_sold: z.boolean().nullable().optional(),
  attribute_data: z.array(z.object({ attribute_name: z.string(), value: z.string().nullable().optional(), label: z.string().nullable().optional() })).nullable().optional(),
  marketplaceListingRenderableIfLoggedOut: z.object({ marketplace_listing_category_name: z.string().nullable().optional() }).nullable().optional(),
  is_shipping_offered: z.boolean().nullable().optional(),
});

export default defineOperation({
  name: "GET /marketplace/item/:id/",
  effect: "read",
  rest: { method: "GET", path: "/marketplace/item/:id/" },
  html: { fields: { scripts: { css: 'script[type="application/json"]', all: true, json: true } } },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  needs: { id: { from: searchListings.name, pick: (r) => r.listings[0]?.id } },
  response: z.object({ scripts: z.array(z.unknown()).min(1) }).transform((v, ctx) => {
    const targets = valuesOf(valuesOf(v.scripts, "marketplace_product_details_page"), "target").filter(
      (t): t is Record<string, unknown> => t !== null && typeof t === "object" && !Array.isArray(t),
    );
    if (!targets.length) {
      // Facebook's "this content isn't available" page: no such listing (or no longer public).
      if (routeName(v.scripts) === ERROR_ROUTE) return { listing: null };
      ctx.addIssue({ code: "custom", path: ["marketplace_product_details_page", "target"], message: "the page no longer carries the listing where it is looked for" });
      return z.NEVER;
    }
    // Only the page's own listing: every part of it carries its id.
    const parsed = detail.safeParse(merged(targets.filter((t) => t.id === targets[0]!.id)));
    if (!parsed.success) {
      for (const issue of parsed.error.issues) ctx.addIssue({ ...issue, path: ["target", ...issue.path] } as never);
      return z.NEVER;
    }
    return { listing: parsed.data };
  }),
});
