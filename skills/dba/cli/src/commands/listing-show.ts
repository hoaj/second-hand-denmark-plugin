import { z } from "zod";
import { defineCommand, inputFailure, type Call } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getListing from "../operations/getListing";
import getVehicle from "../operations/getVehicle";
import { redactDescription } from "../lib/redact";

const ORIGIN = "https://www.dba.dk";

/**
 * The listing's number from an id (27951803) or a dba.dk URL: a marketplace item (/recommerce/forsale/item/27951803),
 * a vehicle (/mobility/item/27527133) or the short /27951803. `vehicle` is undefined when neither the input says which.
 */
function listingId(input: string): { id: string; vehicle?: boolean } | undefined {
  const s = input.trim();
  if (/^\d+$/.test(s)) return { id: s };
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return undefined;
  }
  if (!/(^|\.)dba\.dk$/.test(url.hostname)) return undefined;
  const m = /^\/(?:(recommerce\/forsale|mobility)\/item\/)?(\d+)\/?$/.exec(url.pathname);
  return m ? { id: m[2]!, vehicle: m[1] ? m[1] === "mobility" : undefined } : undefined;
}

const MONTHS = ["jan", "feb", "mar", "apr", "maj", "jun", "jul", "aug", "sep", "okt", "nov", "dec"];

/** A vehicle page's "30. dec. 2026, 11.31" → ISO 8601 in Danish time, as edited() reads the marketplace's. */
function updated(text: string | null): string | null {
  const m = text && /(\d{1,2})\. (\p{L}+)\.? (\d{4}), (\d{1,2})[.:](\d{2})/u.exec(text);
  const month = m ? MONTHS.indexOf(m[2]!.slice(0, 3).toLowerCase()) + 1 : 0;
  return m && month > 0 ? edited(`${m[1]}.${month}.${m[3]} kl. ${m[4]}:${m[5]}`) : null;
}

/** A 404 or 410 for the item page: no listing with that id there. */
const gone = (e: unknown) => e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "");
const NO_LISTING = "No listing with that --id: it never existed or was taken down. Take one from `listing search`.";

/** "11.500 kr." → 11500; null when the text holds no amount (a wanted item's "Ønsker at købe"). */
function kroner(text: string | null): number | null {
  const m = text && /(\d[\d.]*)(?:,\d+)?\s*kr/.exec(text);
  return m ? Number(m[1]!.replace(/\./g, "")) : null;
}

/** "Sidst redigeret: 28.12.2026 kl. 14:44 ・ …" (or 4.9.2025) → ISO 8601 in Danish time (UTC+1, or +2 in summer). */
function edited(info: string): string | null {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4}) kl\. (\d{1,2}):(\d{2})/.exec(info);
  if (!m) return null;
  const [d, mo, y, h, mi] = m.slice(1).map((n) => n!.padStart(2, "0"));
  const local = `${y}-${mo}-${d}T${h}:${mi}:00`;
  // Denmark's offset on that date: what Intl says the time zone is at that instant.
  const asUtc = new Date(`${local}Z`);
  const tz = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Copenhagen", timeZoneName: "shortOffset" }).formatToParts(asUtc).find((p) => p.type === "timeZoneName")?.value;
  const hours = Number(/GMT([+-]\d+)/.exec(tz ?? "")?.[1] ?? 1);
  return `${local}+${String(hours).padStart(2, "0")}:00`;
}

/** "Bellisvej 4 b, 6700 Esbjerg" → "6700 Esbjerg": the street is left out, since a private seller's may be their home. */
function town(address: string | null): string | null {
  return address?.split(",").pop()?.trim() || null;
}

export default defineCommand({
  name: "listing show",
  summary: "One listing: title, price, description, condition, location, images, category, attributes and whether it is sold",
  args: z.object({ id: z.string().min(1).describe("the listing's id or its dba.dk URL, as `listing search` lists them") }),
  uses: [getListing, getVehicle],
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
    sold: z.boolean().nullable(),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  }),
  run: async (args, { call }) => {
    const parsed = listingId(args.id);
    if (!parsed) inputFailure("--id takes a listing's number or its dba.dk URL, as `listing search` lists them.");
    const { id } = parsed;
    // A vehicle has its own page; a bare number may be either, so a marketplace 404 tries the vehicle page next.
    if (parsed.vehicle === true) return showVehicle(id, call);
    // There is no list of every listing to check the id against first: a 404 for an id that names no listing (or one
    // taken down) is the user's input (exit 2). The daily check calls the Operation with an id from a search, so a moved
    // page stays Drift.
    const page = await call(getListing, { id }).catch((e) => {
      if (gone(e)) return parsed.vehicle === false ? inputFailure(NO_LISTING) : null;
      throw e;
    });
    if (!page) return showVehicle(id, call);
    const attributes = page.attributes
      .map((a) => {
        const at = a.indexOf(":");
        return at > 0 ? { name: a.slice(0, at).trim(), value: a.slice(at + 1).trim() } : null;
      })
      .filter((a): a is { name: string; value: string } => a !== null);
    if (page.tradeType) attributes.unshift({ name: "Annoncetype", value: page.tradeType });
    const ld = page.jsonLd;
    const ldPrice = ld?.offers?.price !== undefined ? Number(ld.offers.price) : NaN;
    const free = page.tradeType === "Gives væk";
    const availability = ld?.offers?.availability;
    return {
      site: "dba",
      id,
      url: `${ORIGIN}/recommerce/forsale/item/${id}`,
      title: page.title,
      priceDKK: free ? 0 : Number.isFinite(ldPrice) ? ldPrice : kroner(page.priceText),
      description: redactDescription(page.description),
      condition: attributes.find((a) => a.name === "Stand")?.value ?? null,
      location: town(page.address),
      publishedAt: edited(page.info),
      images: page.images,
      // The breadcrumbs without their first, "Markedspladsen": "Møbler og indretning > Sofaer og lænestole > Sofaer".
      category: page.breadcrumbs.length > 1 ? page.breadcrumbs.slice(1).join(" > ") : (ld?.additionalProperty?.find((p) => p.name === "category")?.value ?? null),
      sold: availability ? /SoldOut/i.test(availability) : null,
      attributes,
    };
  },
});

/** These vehicle facts identify the vehicle, and through it its owner: never shown (lib/redact.ts keeps them out of the description too). */
const HIDDEN = /^(Registreringsnummer|Stelnummer)$/i;

async function showVehicle(id: string, call: Call) {
  const page = await call(getVehicle, { id }).catch((e) => {
    if (gone(e)) inputFailure(NO_LISTING);
    throw e;
  });
  const product = page.jsonLd.find((l) => l["@type"] === "Product");
  const crumbs = page.jsonLd.find((l) => l["@type"] === "BreadcrumbList")?.itemListElement?.map((i) => i.item.name) ?? [];
  const attributes = page.specs
    // A label may carry its tooltip's text after it: "Brændstofforbrug (NEDC)NEDC var den ..." → "Brændstofforbrug (NEDC)".
    .map((a) => ({ name: a.name.replace(/^([^(]*\([^)]*\)).+$/, "$1").trim(), value: a.value ?? "" }))
    .filter((a) => !HIDDEN.test(a.name));
  if (page.equipment.length > 0) attributes.push({ name: "Udstyr", value: page.equipment.join(", ") });
  const price = product?.offers?.price !== undefined ? Number(product.offers.price) : NaN;
  const availability = product?.offers?.availability;
  return {
    site: "dba",
    id,
    url: `${ORIGIN}/mobility/item/${id}`,
    title: page.title,
    priceDKK: Number.isFinite(price) ? price : kroner(page.priceText),
    description: redactDescription(page.description),
    condition: attributes.find((a) => a.name === "Stand")?.value ?? null,
    location: town(page.address),
    publishedAt: updated(page.updated),
    // The srcset's first (largest) picture.
    images: page.images.map((s) => s?.trim().split(/\s+/)[0]).filter((u): u is string => !!u),
    // The breadcrumbs without their first, "DBA": "Bil > Biler > Peugeot > 107".
    category: crumbs.length > 1 ? crumbs.slice(1).join(" > ") : null,
    sold: availability ? /SoldOut/i.test(availability) : null,
    attributes,
  };
}
