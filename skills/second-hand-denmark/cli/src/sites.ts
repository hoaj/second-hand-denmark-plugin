// What each site skill covers and where it falls short (from each skill's own report and SKILL.md), which sites mix
// private sellers with dealers, and how --location reaches the sites that filter by place.
import { DANISH_PLACES } from "../../../facebook-marketplace/cli/src/lib/danish-places";
import { MAX_CENTRE_KM, findPlace as findDanishPlace, km } from "../../../facebook-marketplace/cli/src/lib/places";
import type { SiteName } from "./taxonomy";

export type SiteInfo = { site: string; scopeNote: string };

export const SITE_INFO: Record<SiteName, SiteInfo> = {
  dba: {
    site: "dba.dk",
    scopeNote:
      "DBA's Markedspladsen, Denmark's largest marketplace, and its vehicles (cars, motorcycles, scooters, ATVs, boats, caravans, motorhomes): for sale, given away and wanted; no property or jobs. Private sellers only (--seller private) and only listings in DBA's Danish regions (Færøerne and Grønland included). About 50 a page, up to page 50. Search results carry no condition. --location narrows to the place's DBA region.",
  },
  guloggratis: {
    site: "guloggratis.dk",
    scopeNote:
      "Gul og Gratis: all categories, vehicles and boats included. Private sellers only (--seller private) and only listings the site places in Denmark, Færøerne or Grønland (listings it places nowhere, mostly dealers', are left out). Up to 60 a page. --location narrows to the Gul og Gratis areas around the place's region.",
  },
  "facebook-marketplace": {
    site: "facebook.com/marketplace",
    scopeNote:
      "Facebook Marketplace in Denmark, read signed out in headless Chrome: about 100 listings a search from several ordinary searches a few seconds apart, centred on the --location place (København without one), Danish listings only. It cannot tell private sellers from businesses, so its listings may include dealers' (sellerType null). No vehicle or boat category. Asked often, Facebook shows a sign-in wall (exit 5): use it sparingly.",
  },
  vinted: {
    site: "vinted.dk",
    scopeNote:
      "Vinted, searched only when --sites names it: clothes, shoes, kids' things, books, home and electronics; no vehicles. Only sellers in Denmark (each listing checked on its own page) and private sellers only (--seller private), so a page holds 0 to 12 listings and total is null; clothes searches give few, as most of Vinted's listings are foreign. vinted.dk allows about 15 listing pages a minute: a second search within a minute can fail with HTTP 429. No location, date or shipping in results.",
  },
  bilbasen: {
    site: "bilbasen.dk",
    scopeNote:
      "Bilbasen: used cars, vans and motorhomes for sale (no leasing, no motorcycles, caravans or boats). Private sellers only (--seller private; most of Bilbasen's listings are dealers') and only listings Bilbasen places in a Danish region. 30 a page; no date, condition or shipping in results. --location narrows to the place's Bilbasen region.",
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

/** The marketplaces where private people and dealers mix: they search private sellers only. */
export const MIXED_SITES: readonly SiteName[] = ["dba", "guloggratis", "facebook-marketplace", "vinted", "bilbasen"];
/** The mixed sites whose `listing search` takes --seller private. Facebook cannot tell the two apart. */
export const PRIVATE_FLAG_SITES: readonly SiteName[] = ["dba", "guloggratis", "vinted", "bilbasen"];

/** A --location: the place facebook-marketplace's own table names, and what each site that filters by place gets. */
export type Place = {
  /** As the user gave it: Facebook resolves it itself, from the same table. */
  input: string;
  name: string;
  /** False when Facebook has no city page within reach of the place (Anholt). */
  facebook: boolean;
  dba: string;
  guloggratis: string;
  bilbasen: string;
  /** The place's postcode, or the nearest place's that has one: it decides the regions. */
  postcode: number;
};

/**
 * DBA's regions by postcode. DBA's own town list (its search's location filter, read 2026-12-30) puts every town under
 * one region, with the town's postcode in its id (1.200009.215000 is 5000 Odense); sorted by postcode, the towns fall
 * into these runs. A postcode belongs to the last run that starts at or below it.
 */
const DBA_RUNS: readonly [from: number, region: string][] = [
  [0, "0.200001"], // København og omegn
  [2942, "0.200002"], // Nordsjælland
  [3500, "0.200001"], // Værløse
  [3520, "0.200002"],
  [3700, "0.200010"], // Bornholm
  [4000, "0.200003"], // Vestsjælland
  [4244, "0.200004"], // Agersø and Omø: Sydsjælland og Lolland-Falster
  [4250, "0.200003"],
  [4600, "0.200004"],
  [5000, "0.200009"], // Fyn
  [5602, "0.200008"], // Avernakø and Bjørnø, as DBA files them: Syd- og Sønderjylland
  [5610, "0.200009"],
  [5943, "0.200008"], // Strynø, likewise
  [5953, "0.200009"],
  [6000, "0.200008"],
  [6900, "0.200007"], // Midt- og Vestjylland
  [7000, "0.200008"], // Fredericia, Vejle, Give
  [7330, "0.200007"],
  [8000, "0.200006"], // Østjylland
  [8800, "0.200007"], // Viborg
  [8830, "0.200006"],
  [9000, "0.200005"], // Nordjylland
];

/**
 * Gul og Gratis' areas for each DBA region (its --region takes several, comma-separated, as one OR). Gul og Gratis
 * has its own coarser regions that overlap (Hovedstaden and København og omegn; Midt- og Østsjælland reaches from
 * Hedehusene and Greve to Holbæk and Køge), so a DBA region gets every area that holds its towns: each area's newest
 * listings in six categories (about 4,700, read 2026-12-30), their postcodes put in DBA's regions.
 */
const GULOGGRATIS: Record<string, string> = {
  "0.200001": "koebnhavnogomegn,hovedstanden,midtogoetsjaelland,nordsjaelland", // Greve, Hedehusene; Værløse
  "0.200002": "nordsjaelland,hovedstanden,koebnhavnogomegn", // Hørsholm, Farum, Allerød
  "0.200003": "vestsjaelland,midtogoetsjaelland,sydsjaellandlollandfalstermoen", // Herlufmagle
  "0.200004": "sydsjaellandlollandfalstermoen,midtogoetsjaelland",
  "0.200005": "nordjylland",
  "0.200006": "oestjylland,vestogmidtjylland,sydjylland", // Silkeborg, Kjellerup; Hedensted
  "0.200007": "vestogmidtjylland,nordvestjylland",
  "0.200008": "sydjylland,soenderjylland,vestogmidtjylland", // Tarm
  "0.200009": "fyn",
  "0.200010": "bornholm",
};

/**
 * Bilbasen's regions by postcode, as its own listings carry them (about 390 towns sampled 2026-12-30, and the towns
 * near each border). Bilbasen draws its borders its own way, unlike DBA's: Viborg and Hobro in Østjylland, Thisted and
 * Mors in Nordjylland but Hurup Thy in Vestjylland, Greve in Syd- og Vestsjælland, Hørsholm in København. A postcode
 * belongs to the last run that starts at or below it. Its --zipcode is not used: it refuses a postcode it does not
 * know (1500, the one København gets), and then the whole site fails.
 */
const BILBASEN_RUNS: readonly [from: number, region: string][] = [
  [0, "københavn"],
  [2670, "syd-vestsjælland"], // Greve, Solrød, Karlslunde
  [2700, "københavn"],
  [3000, "nordsjælland"],
  [3700, "bornholm"],
  [4000, "syd-vestsjælland"],
  [4800, "lolland-falster"],
  [5000, "fyn"],
  [6000, "syd-sønderjylland"],
  [6830, "vestjylland"], // Nørre Nebel
  [6840, "syd-sønderjylland"], // Oksbøl, Henne
  [6870, "vestjylland"], // Ølgod, Tarm, Skjern, Ringkøbing
  [7000, "syd-sønderjylland"], // Fredericia, Vejle, Billund, Grindsted
  [7260, "vestjylland"], // Sønder Omme, Sønder Felding
  [7300, "syd-sønderjylland"], // Jelling
  [7323, "vestjylland"], // Give, Brande, Herning, Holstebro, Lemvig
  [7700, "nordjylland"], // Thisted, Hanstholm, Snedsted, Bedsted
  [7760, "vestjylland"], // Hurup Thy, Skive
  [7900, "nordjylland"], // Mors
  [8000, "østjylland"], // Aarhus to Randers, Viborg
  [9000, "nordjylland"],
  [9500, "østjylland"], // Hobro
  [9510, "nordjylland"],
  [9550, "østjylland"], // Mariager
  [9560, "nordjylland"],
  [9620, "østjylland"], // Aalestrup, Møldrup
  [9640, "nordjylland"],
];

const runRegion = (runs: readonly [number, string][], postcode: number): string => {
  let region = runs[0]![1];
  for (const [from, r] of runs) if (postcode >= from) region = r;
  return region;
};

export const dbaRegion = (postcode: number): string => runRegion(DBA_RUNS, postcode);
export const bilbasenRegion = (postcode: number): string => runRegion(BILBASEN_RUNS, postcode);

/** The place a --location value names (a Danish town, village or postcode, as facebook-marketplace takes it), or null. */
export function findPlace(value: string): Place | null {
  const p = findDanishPlace(value);
  if (!p) return null;
  let postcode = p.postcodes[0];
  if (postcode === undefined) {
    // København and Aarhus are in the table without a postcode: take the nearest place that has one.
    let best = Infinity;
    for (const [, , latitude, longitude, codes] of DANISH_PLACES) {
      if (!codes.length) continue;
      const d = km(p, { latitude, longitude });
      if (d < best) [best, postcode] = [d, codes[0]];
    }
  }
  const dba = dbaRegion(postcode!);
  return { input: value, name: p.name, facebook: p.centre.km <= MAX_CENTRE_KM, dba, guloggratis: GULOGGRATIS[dba]!, bilbasen: bilbasenRegion(postcode!), postcode: postcode! };
}
