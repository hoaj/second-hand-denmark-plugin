// Shared by the commands: links on www, category ids, prices and listing fields.
export const SITE = "guloggratis";
export const WWW = "https://www.guloggratis.dk";

/** A path the API gives (/annonce/<uuid>/<slug>) as a link that opens it on www. */
export const absolute = (path: string) => new URL(path, WWW).toString();

/** The site's price is in øre; the CLI prints whole kroner. */
export const kroner = (raw: number | null | undefined) => (raw == null ? null : Math.round(raw / 100));

/** A category's id as `category list` prints it: its path under /kategori/ (sport-og-fritid/cykling). */
export const categoryId = (url: string) => url.replace(/^\/kategori\//, "").replace(/\/$/, "");

/**
 * The --category / --parent a user gives, as the path the API filters on (/kategori/sport-og-fritid/cykling).
 * Takes the id `category list` prints, the path, or a www link. Null when it is none of them.
 */
export function categoryPath(raw: string): string | null {
  let s = raw.trim();
  if (/^https?:\/\//i.test(s)) {
    try {
      s = new URL(s).pathname;
    } catch {
      return null;
    }
  }
  s = s.replace(/^\/+/, "").replace(/^kategori\//, "").replace(/\/+$/, "");
  return /^[a-z0-9-]+(\/[a-z0-9-]+)*$/.test(s) ? `/kategori/${s}` : null;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

/** A listing id from the id itself or a /annonce/<uuid>/<slug> link. */
export const listingId = (raw: string) => raw.match(UUID)?.[0]?.toLowerCase() ?? null;

/** "Varens stand" (cf-varens-stand in search results, varens-stand on a listing). */
export const condition = (fields: { slug: string; value: string | null }[] | null) =>
  fields?.find((f) => f.slug.replace(/^cf-/, "") === "varens-stand")?.value || null;

/** The listing's own "Forsendelse" field (Ja/Nej), else true when it can be bought and sent through SikkerHandel. */
export function shipping(fields: { slug: string; value: string | null }[] | null, transaction: boolean | null) {
  const v = fields?.find((f) => f.slug.replace(/^cf-/, "") === "forsendelse")?.value?.toLowerCase();
  if (v === "ja") return true;
  if (v === "nej") return transaction ? true : false;
  return transaction ? true : null;
}

/**
 * Some listings have no title of their own (the site shows none either): name them from their fields,
 * brand and model, else product type, so every listing has a title.
 */
export function title(raw: string, fields: { slug: string; value: string | null }[] | null) {
  if (raw.trim()) return raw.trim();
  const get = (slug: string) => fields?.find((f) => f.slug.replace(/^cf-/, "") === slug)?.value?.trim() || "";
  return [get("maerke"), get("model")].filter(Boolean).join(" ") || get("produkttype") || "Annonce uden titel";
}

type Area = { value: string; title: string; count: number | null };
type AreaTree = { countries: { country: Area & { countryCode: string }; regions: { region: Area; cities: Area[] }[] }[] };

/** Færøerne and Grønland count as Danish; every other country's listings are left out. */
const DANISH = new Set(["DK", "FO", "GL"]);
const isDanish = (c: { country: { countryCode: string } }) => DANISH.has(c.country.countryCode.toUpperCase());

/** Every area the search's --region takes, as `region list` prints it: the Danish countries, their regions, then their towns. */
export const areas = (t: AreaTree) =>
  t.countries.filter(isDanish).flatMap(({ country, regions }) => [
    { id: country.value, name: country.title, parentId: null, count: country.count },
    ...regions.flatMap(({ region, cities }) => [
      { id: region.value, name: region.title, parentId: country.value, count: region.count },
      ...cities.map((c) => ({ id: c.value, name: c.title, parentId: region.value, count: c.count })),
    ]),
  ]);

/** The country slugs the search's `area` filter takes, Danish (the default area) or foreign. */
export const countries = (t: AreaTree, danish: boolean) => t.countries.filter((c) => isDanish(c) === danish).map((c) => c.country.value);

/**
 * Whether a listing's postcode can be Danish: four digits 0800-9990 (Grønland's 39xx included) or
 * Færøerne's three digits 100-970. The site's country tag alone is not enough: it tags a listing at
 * 25358 Horst (Germany) Grønland and one at 000003730 Saint-Jean-de-Losne (France) Danmark.
 * A listing with no postcode can't be told this way and passes.
 */
export function danishZipcode(zip: string | null) {
  if (zip == null) return true;
  const n = Number(zip);
  return /^\d{4}$/.test(zip) ? n >= 800 && n <= 9990 : /^\d{3}$/.test(zip) && n >= 100 && n <= 970;
}

/** The filter query the area list needs: the same as the site's search page sends with no filter. */
export const AREA_QUERY = { filterQuery: { sorting: "Relevancy", weapons: true, categoryFields: [] } };
