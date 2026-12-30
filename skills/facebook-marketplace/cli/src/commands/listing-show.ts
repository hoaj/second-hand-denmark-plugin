import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getListing from "../operations/getListing";
import { isoFromSeconds, kroner, listingUrl } from "../lib/relay";
import { isDanishListingPage } from "../lib/places";

/** The listing id from an id or a Marketplace URL (`/marketplace/item/<id>/`). */
function listingId(input: string): string | undefined {
  const s = input.trim();
  if (/^\d{5,25}$/.test(s)) return s;
  return s.match(/^https?:\/\/(?:[a-z]+\.)?facebook\.com\/marketplace\/item\/(\d{5,25})(?:[/?#]|$)/i)?.[1];
}

export default defineCommand({
  name: "listing show",
  summary: "One Marketplace listing: price, description, condition, photos, place, category, sold or not (no seller data)",
  args: z.object({ id: z.string().min(1).describe("a listing id or its URL, as `listing search` prints them") }),
  uses: [getListing],
  output: z.object({
    site: z.string().min(1),
    id: z.string().min(1),
    url: z.string().min(1),
    title: z.string().min(1),
    priceDKK: z.number().nullable(),
    description: z.string().nullable(),
    condition: z.string().nullable(),
    location: z.string().nullable(),
    publishedAt: z.string().nullable(),
    images: z.array(z.string().min(1)),
    category: z.string().nullable(),
    sold: z.boolean().nullable(),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  }),
  run: async (args, { call }) => {
    const id = listingId(args.id);
    if (!id) inputFailure("--id must be a Marketplace listing id (digits) or its URL (https://www.facebook.com/marketplace/item/<id>/).");
    const { listing: l } = await call(getListing, { id: id! });
    if (!l) inputFailure(`No public Marketplace listing ${id}: it does not exist, was removed, or is not shown to signed-out visitors.`);
    // Denmark only: the page names the listing's place ("Sønderborg, Danmark", "Toftlund, Tønder"; "Malmö, M" in Sweden)
    // and its city page.
    if (!isDanishListingPage(l!.location_text?.text, l!.location_vanity_or_id)) inputFailure(`Marketplace listing ${id} is not in Denmark (or does not say where it is): this skill shows Danish listings only.`);
    const attrs = (l!.attribute_data ?? []).flatMap((a) => {
      const value = a.label || a.value;
      return a.attribute_name && value ? [{ name: a.attribute_name, value }] : [];
    });
    if (l!.is_shipping_offered !== null && l!.is_shipping_offered !== undefined) attrs.push({ name: "Shipping", value: l!.is_shipping_offered ? "offered" : "not offered" });
    return {
      site: "facebook-marketplace",
      id: l!.id,
      url: listingUrl(l!.id),
      title: l!.marketplace_listing_title,
      priceDKK: kroner(l!.listing_price?.amount, l!.listing_price?.currency),
      description: l!.redacted_description?.text || null,
      condition: attrs.find((a) => a.name === "Condition")?.value ?? null,
      location: l!.location_text?.text || null,
      publishedAt: isoFromSeconds(l!.creation_time),
      images: l!.listing_photos.flatMap((p) => (p.image?.uri ? [p.image.uri] : [])),
      category: l!.marketplaceListingRenderableIfLoggedOut?.marketplace_listing_category_name || null,
      sold: l!.is_sold ?? null,
      attributes: attrs,
    };
  },
});
