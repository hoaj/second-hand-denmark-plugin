// From captures/listing-show/GET-api-bas-vip-site-id.shape.json (GET /api/bas-vip-site/:id).
// Our own Operation: the listing page's server renders from it and its scripts never ask for it, so the
// Capture sent it from the page. It holds the seller's name, address and phone numbers: none is read here.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const named = z.array(z.object({ name: z.string(), displayValue: z.string() }));

export default defineOperation({
  name: "GET /api/bas-vip-site/:id",
  effect: "read",
  rest: { method: "GET", path: "/api/bas-vip-site/:id" },
  variables: z.object({ id: z.string().regex(/^\d+$/) }),
  response: z.object({
    listing: z.object({
      externalId: z.number(),
      canonicalUrl: z.string(),
      vehicle: z.object({
        make: z.string(),
        model: z.string(),
        variant: z.string().nullable().optional(),
        details: named,
        modelInformation: named.optional(),
        equipment: z.array(z.object({ value: z.string() })).optional(),
      }),
      description: z.string().nullable().optional(),
      media: z.object({ images: z.array(z.object({ url: z.string() })) }),
      // Only the seller's kind and town: name, street, phone numbers and ids are never read.
      seller: z.object({ type: z.string(), address: z.object({ zipCode: z.number().optional(), city: z.string().optional() }).nullable().optional() }),
    }),
    tracking: z.object({
      gtm: z.object({
        dataLayer: z.object({
          // t: OFFERED while for sale; cdt: created (Unix seconds); prc.amt: price in øre.
          a: z.object({ t: z.string(), cdt: z.number().nullable().optional(), prc: z.object({ amt: z.number() }).nullable().optional() }),
          // Where Bilbasen places the listing: l1 is the country. Missing when it does not know the postcode.
          l: z.object({ l1: z.object({ n: z.string() }) }).nullable().optional(),
        }),
      }),
    }),
  }),
  needs: { id: { from: "POST /api/search/by-request", pick: (r) => (r as { listings: { externalId: number }[] }).listings[0]?.externalId.toString() } },
});
