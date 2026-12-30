// What each site skill covers and where it falls short (from each skill's own report and SKILL.md), and how --location
// reaches the sites that filter by place.
import type { SiteName } from "./taxonomy";

export type SiteInfo = { site: string; scopeNote: string };

export const SITE_INFO: Record<SiteName, SiteInfo> = {
  dba: {
    site: "dba.dk",
    scopeNote:
      "DBA's Markedspladsen, Denmark's largest marketplace: private and business sellers, for sale, given away and wanted (no cars, boats, property or jobs). About 53 a page, up to page 50. Search results carry no condition. --location narrows to a DBA region.",
  },
  guloggratis: {
    site: "guloggratis.dk",
    scopeNote:
      "Gul og Gratis: private and business sellers, all categories, Denmark only. Up to 60 a page. --location narrows to a Gul og Gratis area.",
  },
  "facebook-marketplace": {
    site: "facebook.com/marketplace",
    scopeNote:
      "Facebook Marketplace in Denmark, read signed out in headless Chrome. At most 24 results and one page a search, centred on one city (København unless --location names another of its 21 cities), and Facebook holds to the radius loosely. No seller type or condition in search. Asked often, Facebook shows a sign-in wall (exit 5): use it sparingly.",
  },
  vinted: {
    site: "vinted.dk",
    scopeNote:
      "Vinted: clothes, shoes, kids' things, books, home and electronics. Mixes in listings from other Vinted countries (Poland, Sweden and others), prices converted to DKK. 24 a page, at most 960 hits. No location, date or shipping in results.",
  },
  sellpy: {
    site: "sellpy.dk",
    scopeNote:
      "Sellpy's Danish shop: one business reseller shipping from its warehouse, mostly clothes, also home, media and toys. 40 a page, at most 2,400 hits; free text matches very broadly, so a category helps.",
  },
  "rodekors-genbrug": {
    site: "rodekorsgenbrug.dk",
    scopeNote:
      "Røde Kors Genbrug's national webshop: about 21,500 items in stock from Red Cross charity shops (sold items are gone). 24 a page, fuzzy matching. Furniture and large items are mostly Click & Collect at the shop.",
  },
  boerneloppen: {
    site: "boerneloppen.dk",
    scopeNote:
      "Børneloppen's webshop: used children's clothes, shoes, toys, prams and bikes from private stand renters in 16 stores, sold on commission. 20 a page; no total, no dates and no price filter on the site (price limits filter the page). Items sell within days.",
  },
  genbyg: {
    site: "genbyg.dk",
    scopeNote:
      "Genbyg: one business seller of reclaimed building materials (doors, windows, floors, tiles, lamps) from one warehouse in Kastrup, delivered nationwide. Only a few categories map here. Price limits and price sorts work within the page.",
  },
  dab: {
    site: "auktionshuset.dk",
    scopeNote:
      "Auktionshuset dab: online auctions of bankruptcy and surplus goods from businesses all over Denmark. priceDKK is the current bid without the buyer's fee and VAT, and lots end within days. Most lots must be collected. Without a category a word search reaches at most 3 auctions.",
  },
  klaravik: {
    site: "klaravik.dk",
    scopeNote:
      "Klaravik: timed auctions of used machines, tools and vehicles from companies, all in Denmark. priceDKK is the current leading bid (0 before the first bid). The buyer collects. Price limits filter the page.",
  },
};

export type Place = { name: string; facebook: string; dba: string; guloggratis: string };

/** Facebook's 21 cities, each with the DBA region and the Gul og Gratis area it lies in. */
export const PLACES: Place[] = [
  { name: "København", facebook: "København", dba: "0.200001", guloggratis: "koebnhavnogomegn" },
  { name: "Frederiksberg", facebook: "Frederiksberg", dba: "0.200001", guloggratis: "koebnhavnogomegn" },
  { name: "Roskilde", facebook: "Roskilde", dba: "0.200003", guloggratis: "midtogoetsjaelland" },
  { name: "Køge", facebook: "Køge", dba: "0.200004", guloggratis: "midtogoetsjaelland" },
  { name: "Hillerød", facebook: "Hillerød", dba: "0.200002", guloggratis: "nordsjaelland" },
  { name: "Holbæk", facebook: "Holbæk", dba: "0.200003", guloggratis: "vestsjaelland" },
  { name: "Kalundborg", facebook: "Kalundborg", dba: "0.200003", guloggratis: "vestsjaelland" },
  { name: "Slagelse", facebook: "Slagelse", dba: "0.200003", guloggratis: "vestsjaelland" },
  { name: "Næstved", facebook: "Næstved", dba: "0.200004", guloggratis: "sydsjaellandlollandfalstermoen" },
  { name: "Odense", facebook: "Odense", dba: "0.200009", guloggratis: "odense" },
  { name: "Svendborg", facebook: "Svendborg", dba: "0.200009", guloggratis: "svendborg" },
  { name: "Sønderborg", facebook: "Sønderborg", dba: "0.200008", guloggratis: "sonderborg" },
  { name: "Kolding", facebook: "Kolding", dba: "0.200008", guloggratis: "kolding" },
  { name: "Vejle", facebook: "Vejle", dba: "0.200008", guloggratis: "vejle" },
  { name: "Esbjerg", facebook: "Esbjerg", dba: "0.200008", guloggratis: "esbjerg" },
  { name: "Horsens", facebook: "Horsens", dba: "0.200006", guloggratis: "horsens" },
  { name: "Aarhus", facebook: "Aarhus", dba: "0.200006", guloggratis: "aarhus" },
  { name: "Silkeborg", facebook: "Silkeborg", dba: "0.200006", guloggratis: "silkeborg" },
  { name: "Herning", facebook: "Herning", dba: "0.200007", guloggratis: "herning" },
  { name: "Randers", facebook: "Randers", dba: "0.200006", guloggratis: "randers" },
  { name: "Aalborg", facebook: "Aalborg", dba: "0.200005", guloggratis: "aalborg" },
];

const ascii = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replaceAll("æ", "ae")
    .replaceAll("ø", "oe")
    .replaceAll("å", "aa");
const ALIASES: Record<string, string> = { kbh: "København", copenhagen: "København", arhus: "Aarhus", aarhus: "Aarhus", koge: "Køge" };

/** The place a --location value names (any case, with or without æøå), or null. */
export function findPlace(value: string): Place | null {
  const wanted = ALIASES[ascii(value)] ?? value;
  return PLACES.find((p) => ascii(p.name) === ascii(wanted)) ?? null;
}
