// Where a Marketplace search is centred: a Facebook city page, by its numeric id. Only "copenhagen" works as a name in
// Facebook's own URLs; other Danish names silently fall back to San Francisco, so the CLI always sends an id. Each id
// below came from the city_page of listings in signed-out searches and was checked to centre a search in that city
// (measured 2026-12-30). Rønne is missing: no listing on Bornholm named its city page.

export const LOCATIONS = [
  { id: "109653395718995", name: "København", aliases: ["copenhagen", "kobenhavn", "koebenhavn", "kbh"] },
  { id: "111018075583987", name: "Frederiksberg", aliases: [] },
  { id: "108381695859117", name: "Roskilde", aliases: [] },
  { id: "104031702965615", name: "Køge", aliases: ["koge", "koege"] },
  { id: "108380185857069", name: "Hillerød", aliases: ["hillerod", "hilleroed"] },
  { id: "103782192993912", name: "Holbæk", aliases: ["holbaek"] },
  { id: "103769599661512", name: "Kalundborg", aliases: [] },
  { id: "108387245849162", name: "Slagelse", aliases: [] },
  { id: "103723936333579", name: "Næstved", aliases: ["naestved"] },
  { id: "110637728959835", name: "Odense", aliases: [] },
  { id: "105692946132181", name: "Svendborg", aliases: [] },
  { id: "111650572194719", name: "Sønderborg", aliases: ["sonderborg", "soenderborg"] },
  { id: "114717718539980", name: "Kolding", aliases: [] },
  { id: "110775372283600", name: "Vejle", aliases: [] },
  { id: "106539502715833", name: "Esbjerg", aliases: [] },
  { id: "115863338427438", name: "Horsens", aliases: [] },
  { id: "115061638506051", name: "Aarhus", aliases: ["arhus", "århus"] },
  { id: "106059056100054", name: "Silkeborg", aliases: [] },
  { id: "110827505609187", name: "Herning", aliases: [] },
  { id: "110430238979136", name: "Randers", aliases: [] },
  { id: "115508518460266", name: "Aalborg", aliases: ["alborg", "ålborg"] },
] as const;

export const DEFAULT_LOCATION = LOCATIONS[0];

/** The city-page id for a name from LOCATIONS (any case, æøå or not) or a numeric id; undefined for anything else. */
export function locationId(input: string): string | undefined {
  const s = input.trim().toLowerCase();
  if (/^\d{6,20}$/.test(s)) return s;
  return LOCATIONS.find((l) => l.name.toLowerCase() === s || (l.aliases as readonly string[]).includes(s))?.id;
}

/** The table's name for an id, or null. */
export const locationName = (id: string): string | null => LOCATIONS.find((l) => l.id === id)?.name ?? null;

/** Whether a point lies in Denmark (a box around it, Bornholm included): a city page elsewhere is not one. */
export const inDenmark = (p: { latitude: number; longitude: number }) => p.latitude >= 54.4 && p.latitude <= 57.9 && p.longitude >= 7.9 && p.longitude <= 15.3;
