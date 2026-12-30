import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getListing from "../operations/getListing";

const ORIGIN = "https://www.dba.dk";

/** The listing's number from an id (27951803) or a dba.dk URL (/recommerce/forsale/item/27951803, or the short /27951803). */
function listingId(input: string): string | undefined {
  const s = input.trim();
  if (/^\d+$/.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return undefined;
  }
  if (!/(^|\.)dba\.dk$/.test(url.hostname)) return undefined;
  return /^\/(?:recommerce\/forsale\/item\/)?(\d+)\/?$/.exec(url.pathname)?.[1];
}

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
    sold: z.boolean().nullable(),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  }),
  run: async (args, { call }) => {
    const id = listingId(args.id);
    if (!id) inputFailure("--id takes a listing's number or its dba.dk URL, as `listing search` lists them.");
    // There is no list of every listing to check the id against first: a 404 for an id that names no listing (or one
    // taken down) is the user's input (exit 2). The daily check calls the Operation with an id from a search, so a moved
    // page stays Drift.
    const page = await call(getListing, { id }).catch((e) => {
      if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) inputFailure("No listing with that --id: it never existed or was taken down. Take one from `listing search`.");
      throw e;
    });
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
      description: page.description && page.description.length > 0 ? page.description.join("\n") : null,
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
