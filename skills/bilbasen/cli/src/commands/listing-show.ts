import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getListing from "../operations/getListing";
import { redactDescription } from "../lib/redact";

// Bilbasen's names for the countries it places a listing in that count as Danish.
const DANISH = new Set(["denmark", "danmark", "faroe islands", "færøerne", "greenland", "grønland"]);

/** The listing's number from an id (7089968) or a bilbasen.dk URL (/brugt/bil/<make>/<model>/<variant>/7089968). */
function listingId(input: string): string | undefined {
  const s = input.trim();
  if (/^\d+$/.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return undefined;
  }
  if (!/(^|\.)bilbasen\.dk$/.test(url.hostname)) return undefined;
  return /\/(\d+)\/?$/.exec(url.pathname)?.[1];
}

export default defineCommand({
  name: "listing show",
  summary: "One vehicle: title, price, description, location (town), images, vehicle type, seller type and attributes (year, km, fuel, gear, equipment ...)",
  args: z.object({ id: z.string().min(1).describe("the listing's id or its bilbasen.dk URL, as `listing search` lists them") }),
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
    images: z.array(z.string()),
    category: z.string().nullable(),
    sellerType: z.enum(["private", "business"]).nullable(),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  }),
  run: async (args, { call }) => {
    const id = listingId(args.id);
    if (!id) inputFailure("--id takes a listing's number or its bilbasen.dk URL, as `listing search` lists them.");
    // There is no list of every listing to check the id against first: a 404 for an id that names no listing (or one
    // taken down) is the user's input (exit 2). The daily check calls the Operation with an id from a search, so a moved
    // API stays Drift.
    const r = await call(getListing, { id }).catch((e) => {
      if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) inputFailure("No listing with that --id: it never existed or was taken down. Take one from `listing search`.");
      throw e;
    });
    const { listing: l, tracking } = r;
    const { a, l: place } = tracking.gtm.dataLayer;
    // Denmark only: a listing Bilbasen places in no country (a postcode it does not know) or abroad is not shown.
    if (!place || !DANISH.has(place.l1.n.toLowerCase())) inputFailure("Bilbasen does not place this listing in Denmark (its postcode is abroad or unknown to Bilbasen), and this plugin shows Danish listings only.");
    const v = l.vehicle;
    const info = v.modelInformation ?? [];
    const equipment = (v.equipment ?? []).map((e) => e.value).filter(Boolean);
    const attributes = [...v.details, ...info.filter((i) => i.name !== "Kategori")]
      .map((d) => ({ name: d.name.trim(), value: d.displayValue.trim() }))
      .filter((d) => d.name !== "")
      .concat(equipment.length ? [{ name: "Udstyr", value: equipment.join(", ") }] : []);
    // Postcode and town only: never the street, since a private seller's may be their home.
    const town = l.seller.address?.city ? [l.seller.address.zipCode, l.seller.address.city].filter(Boolean).join(" ") : null;
    return {
      site: "bilbasen",
      id: String(l.externalId),
      url: l.canonicalUrl,
      title: [v.make, v.model, v.variant].filter(Boolean).join(" ").trim(),
      // prc.amt is in øre; a listing with no cash price has none.
      priceDKK: a.prc?.amt ? Math.round(a.prc.amt / 100) : null,
      // The seller's own words, without the phone numbers, e-mail addresses, number plates and chassis numbers they often hold.
      description: l.description?.trim() ? redactDescription(l.description.trim()) : null,
      condition: null,
      location: town,
      publishedAt: a.cdt ? new Date(a.cdt * 1000).toISOString() : null,
      images: l.media.images.map((i) => i.url),
      category: info.find((i) => i.name === "Kategori")?.displayValue ?? null,
      sellerType: l.seller.type === "Private" ? ("private" as const) : l.seller.type === "Dealer" ? ("business" as const) : null,
      attributes,
    };
  },
});
