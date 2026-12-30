// Where a Marketplace search is centred, and whether a listing is in Denmark. Facebook's URLs take only a city page's
// numeric id (only "copenhagen" works as a name; other names silently fall back to San Francisco, and latitude/longitude
// URL parameters are ignored: measured 2026-12-30). So --location names any Danish place or postcode from
// danish-places.ts, and the search is centred on the nearest Facebook city page in facebook-cities.ts.
import { DANISH_PLACES, type Place } from "./danish-places";
import { FACEBOOK_CITIES } from "./facebook-cities";

/** A place further than this from every known Facebook city page cannot be searched from it (Anholt). */
export const MAX_CENTRE_KM = 40;

/** Two spellings of a name for comparing: æøå written out (koebenhavn) and stripped (kobenhavn). */
function folds(s: string): [string, string] {
  const base = s.toLowerCase().replace(/ kommune$/, "").normalize("NFC");
  const strip = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const long = strip(base.replace(/[æä]/g, "ae").replace(/[øö]/g, "oe").replace(/å/g, "aa").replace(/ü/g, "ue"));
  const short = strip(base.replace(/aa/g, "a").replace(/[æä]/g, "ae").replace(/[øö]/g, "o").replace(/å/g, "a").replace(/ü/g, "u"));
  return [long, short];
}

const sameName = (a: string, b: string) => {
  const [a1, a2] = folds(a);
  const [b1, b2] = folds(b);
  return a1 === b1 || a2 === b2;
};

/** Kilometres between two points (haversine). */
export function km(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.latitude - a.latitude) * r) / 2) ** 2 + Math.cos(a.latitude * r) * Math.cos(b.latitude * r) * Math.sin(((b.longitude - a.longitude) * r) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

export type Centre = { id: string; name: string; km: number };

export type Location = {
  name: string;
  municipality: string;
  postcodes: readonly number[];
  latitude: number;
  longitude: number;
  /** The Facebook city page the search is centred on, and how far it is from the place. */
  centre: Centre;
};

/** The nearest Facebook city page to a point. */
export function nearestCentre(p: { latitude: number; longitude: number }): Centre {
  let best: Centre = { id: "", name: "", km: Infinity };
  for (const [id, name, latitude, longitude] of FACEBOOK_CITIES) {
    const d = km(p, { latitude, longitude });
    if (d < best.km) best = { id, name, km: d };
  }
  return { ...best, km: Math.round(best.km * 10) / 10 };
}

const toLocation = ([name, municipality, latitude, longitude, postcodes]: Place): Location => ({
  name,
  municipality,
  postcodes,
  latitude,
  longitude,
  centre: nearestCentre({ latitude, longitude }),
});

/** Names people use for a place the table holds under another name (folded as `folds` does, æøå written out). */
const ALIASES: Record<string, string> = {
  copenhagen: "København",
  kbh: "København",
  elsinore: "Helsingør",
  lyngby: "Kongens Lyngby",
  nykoebings: "Nykøbing Sj",
  nykoebingsjaelland: "Nykøbing Sj",
  nykoebingfalster: "Nykøbing F",
  nykoebingmors: "Nykøbing M",
};

/**
 * The place --location names: a postcode (2100), a name (any case, æøå written or not: Århus, Aarhus, Koebenhavn), or
 * "name, municipality" when several places share the name (Viby, Roskilde). The most populous one of a shared name
 * wins. undefined when no place matches.
 */
export function findPlace(input: string): Location | undefined {
  const s = input.trim();
  if (/^\d{4}$/.test(s)) {
    const code = Number(s);
    const p = DANISH_PLACES.find((p) => p[4].includes(code));
    return p && toLocation(p);
  }
  const [name = "", municipality] = s.split(",").map((x) => x.trim());
  // "Lyngby" alone is Kongens Lyngby; "Lyngby, Syddjurs" is the village.
  const wanted = (!municipality && ALIASES[folds(name)[0]]) || name;
  const find = (n: string) => DANISH_PLACES.find((p) => sameName(p[0], n) && (!municipality || sameName(p[1], municipality)));
  // "Mejrup Kirkeby" is the village GeoNames calls Mejrup.
  const p = find(wanted) ?? (/ (kirkeby|stationsby|by)$/i.test(wanted) ? find(wanted.replace(/ (kirkeby|stationsby|by)$/i, "")) : undefined);
  return p && toLocation(p);
}

/** Places whose name or municipality contains `query`, or whose postcode starts with it (every place without one). */
export function listPlaces(query?: string): Location[] {
  if (!query?.trim()) return DANISH_PLACES.map(toLocation);
  const q = query.trim();
  const [q1, q2] = folds(q);
  return DANISH_PLACES.filter(([name, municipality, , , postcodes]) => {
    if (/^\d+$/.test(q)) return postcodes.some((c) => String(c).startsWith(q));
    return [name, municipality].some((t) => {
      const [t1, t2] = folds(t);
      return t1.includes(q1) || t2.includes(q2);
    });
  }).map(toLocation);
}

export const DEFAULT_LOCATION = "København";

/** Whether a point lies in Denmark's box (Bornholm included): a city page elsewhere is not one. Malmö lies in it too. */
export const inDenmark = (p: { latitude: number; longitude: number }) => p.latitude >= 54.4 && p.latitude <= 57.9 && p.longitude >= 7.9 && p.longitude <= 15.3;

/** Facebook's country names for Denmark, the Faroe Islands and Greenland, in English and Danish. */
const DANISH_COUNTRIES = ["denmark", "danmark", "faroe islands", "færøerne", "greenland", "grønland"];

/** Countries a listing near Denmark's borders can be in, as Facebook may name them. */
const FOREIGN_COUNTRIES = ["sweden", "sverige", "germany", "deutschland", "tyskland", "norway", "norge", "poland", "polen", "netherlands", "holland", "finland", "united kingdom"];

/**
 * Danish regions, former counties and parts of the country Facebook names after a town ("Haderslev, Sonderjylland,
 * Denmark", "Marielyst, Storstrom, Denmark", "Skødstrup, Arhus, Denmark").
 */
const DANISH_REGIONS = ["Vestsjælland", "Storstrøm", "Frederiksborg", "Københavns Amt", "Hovedstaden", "Region Hovedstaden", "Capital Region", "Sjælland", "Region Sjælland", "Zealand", "Syddanmark", "Region Syddanmark", "Southern Denmark", "Midtjylland", "Region Midtjylland", "Central Jutland", "Nordjylland", "Region Nordjylland", "North Denmark", "Sønderjylland", "Fyn", "Jylland", "Lolland", "Falster", "Møn"];

const isCountry = (list: string[]) => (s: string) => list.includes(s.trim().toLowerCase());
const isDanishCountry = isCountry(DANISH_COUNTRIES);
const isForeignCountry = isCountry(FOREIGN_COUNTRIES);

let placeNames: Set<string> | undefined;
let areaNames: Set<string> | undefined;
/** Both folded spellings of every name in `names`. */
const foldedSet = (names: Iterable<string>) => new Set([...names].flatMap((n) => folds(n)));
const inSet = (set: Set<string>, name: string) => folds(name).some((f) => !!f && set.has(f));
/** A town, village or postcode town in the Danish table. */
const isDanishPlace = (name: string) => inSet((placeNames ??= foldedSet(DANISH_PLACES.map((p) => p[0]))), name);
/** A Danish municipality or region (Bornholm, Frederikshavn, Sonderjylland). */
const isDanishArea = (name: string) => inSet((areaNames ??= foldedSet([...DANISH_PLACES.map((p) => p[1]), ...DANISH_REGIONS])), name);

const FACEBOOK_IDS = new Set(FACEBOOK_CITIES.map((c) => c[0]));

/**
 * Whether a place name Facebook writes, "town", "town, area" or "town, area, country", is in Denmark: it ends in a Danish
 * country ("Allinge, Bornholm, Denmark"), or its last part is a Danish municipality or region and its first a Danish
 * place or area ("København S, København", "Hasle, Bornholm", "Toftlund, Tønder"), or it is one part naming a Danish
 * place. Never when a part names another country ("Malmö, Sweden") or the area is not Danish ("Malmö, M": a Swedish
 * county's letter).
 */
function isDanishName(text: string | null | undefined): boolean {
  const parts = (text ?? "").split(",").map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.some(isForeignCountry)) return false;
  const last = parts[parts.length - 1]!;
  if (parts.length > 1 && isDanishCountry(last)) return true;
  if (parts.length === 1) return isDanishPlace(last) || isDanishArea(last);
  return isDanishArea(last) && (isDanishPlace(parts[0]!) || isDanishArea(parts[0]!));
}

export type ReverseGeocode = { city?: string | null; state?: string | null; city_page?: { id?: string | null; display_name?: string | null } | null };

/**
 * Whether a search result is in Denmark, from Facebook's reverse geocode of the listing. Facebook gives a Swedish or
 * German listing a state (Skåne is "M", Sachsen-Anhalt "ST") and a Danish one none; its city page is a known Danish one,
 * or its name says Denmark (isDanishName: "Haderslev, Sonderjylland, Denmark", "Hasle, Bornholm", "Hørsholm"), or the
 * listing's city is a Danish place when the page's name is one part. A listing without a place is left out: nothing
 * says it is in Denmark.
 */
export function isDanishListing(g: ReverseGeocode | null | undefined): boolean {
  if (!g || g.state) return false;
  const name = g.city_page?.display_name ?? "";
  if (name.split(",").some(isForeignCountry)) return false;
  if (g.city_page?.id && FACEBOOK_IDS.has(g.city_page.id)) return true;
  if (isDanishName(name)) return true;
  return !name.includes(",") && !!g.city && isDanishPlace(g.city);
}

/**
 * Whether a listing's own page places it in Denmark: its place text ("Sønderborg, Danmark", "Toftlund, Tønder",
 * "Rønne, Bornholm"; a Swedish one reads "Malmö, M") says so, or its city page (location_vanity_or_id: an id, or
 * "copenhagen") is a known Danish one and the text names no other country.
 */
export function isDanishListingPage(text: string | null | undefined, cityPage?: string | null): boolean {
  if ((text ?? "").split(",").some(isForeignCountry)) return false;
  if (cityPage && (cityPage === "copenhagen" || FACEBOOK_IDS.has(cityPage))) return true;
  return isDanishName(text);
}
