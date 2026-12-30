// The uniform categories: one key, a Danish name, and per site skill the one category id that comes closest. Built from
// each site's real `category list` output (tests/fixtures/<skill>-categories.json holds it; `check` asks the sites again).
//
// The rule: the deepest category that covers the whole key, even when it also holds more (Facebook's "apparel" for
// every clothes key); when a site splits the key with no category above it but the site's root (Vinted and Sellpy
// keep shoes under women, men and children), null. WHOLE_SITE is for a site whose whole catalogue is the key but has
// no single category for it (Genbyg sells only building materials): the search then sends no --category, and Genbyg
// and Børneloppen need --query for it (WHOLE_SITE_NEEDS_QUERY). Genbyg ids must be leaves: Genbyg refuses a category
// with subcategories when no --query is given.

/** Every site skill the wrapper searches, in the order relevance interleaves them. */
export const SITES = [
  "dba",
  "guloggratis",
  "facebook-marketplace",
  "vinted",
  "bilbasen",
  "sellpy",
  "rodekors-genbrug",
  "boerneloppen",
  "genbyg",
  "dab",
  "klaravik",
] as const;
export type SiteName = (typeof SITES)[number];

/** A mapping that means: the whole site, no --category. */
export const WHOLE_SITE = "*";
/** The sites that refuse a search with neither --category nor --query: their WHOLE_SITE keys need --query. */
export const WHOLE_SITE_NEEDS_QUERY: readonly SiteName[] = ["genbyg", "boerneloppen"];

export type Category = { key: string; name: string; sites: Partial<Record<SiteName, string | null>> };

export const CATEGORIES: Category[] = [
  {
    key: "moebler",
    name: "Møbler",
    sites: {
      dba: "0.78",
      guloggratis: "bolig-og-have/mobler",
      "facebook-marketplace": "furniture",
      sellpy: "Ting > Indretning > Møbler",
      "rodekors-genbrug": "603223884107",
      dab: "mobler-boligindretning",
    },
  },
  {
    key: "cykler",
    name: "Cykler",
    sites: {
      dba: "1.69.3963",
      guloggratis: "sport-og-fritid/cykling/cykel",
      "facebook-marketplace": "bicycles",
      vinted: "4333",
      boerneloppen: "cykler-transport/cykler",
    },
  },
  {
    key: "boern",
    name: "Børn og baby",
    sites: {
      dba: "0.68",
      guloggratis: "til-born",
      "facebook-marketplace": "family",
      vinted: "1193",
      sellpy: "Ting > Børneartikler & Legetøj",
      "rodekors-genbrug": "295221166254",
      boerneloppen: WHOLE_SITE,
    },
  },
  {
    key: "legetoej",
    name: "Legetøj",
    sites: {
      dba: "1.68.3912",
      guloggratis: "til-born/legetoj",
      "facebook-marketplace": "toys",
      vinted: "1499",
      sellpy: "Ting > Børneartikler & Legetøj > Legetøj",
      "rodekors-genbrug": "295221166254",
      boerneloppen: "legetoj-boger",
    },
  },
  {
    key: "toej-dame",
    name: "Dametøj",
    sites: {
      dba: "1.71.3941",
      guloggratis: "mode-og-skoenhed/toej",
      "facebook-marketplace": "apparel",
      vinted: "4",
      sellpy: "Kvinder > Tøj",
      "rodekors-genbrug": "294962135214",
      dab: "beklaedning-1",
    },
  },
  {
    key: "toej-herre",
    name: "Herretøj",
    sites: {
      dba: "1.71.3950",
      guloggratis: "mode-og-skoenhed/toej",
      "facebook-marketplace": "apparel",
      vinted: "2050",
      sellpy: "Mænd > Tøj",
      "rodekors-genbrug": "294988841134",
      dab: "beklaedning-1",
    },
  },
  {
    key: "toej-boern",
    name: "Børnetøj",
    sites: {
      dba: "1.68.3913",
      guloggratis: "til-born/bornetoj-og-sko",
      "facebook-marketplace": "apparel",
      vinted: "1193",
      sellpy: "Børn > Tøj",
      "rodekors-genbrug": "294988677294",
      boerneloppen: "toj",
    },
  },
  {
    key: "sko",
    name: "Sko",
    sites: {
      dba: "1.71.3949",
      guloggratis: "mode-og-skoenhed/sko-og-stoevler",
      "facebook-marketplace": "apparel",
      boerneloppen: "sko",
    },
  },
  {
    key: "elektronik",
    name: "Elektronik",
    sites: {
      dba: "0.93",
      guloggratis: "elektronik",
      "facebook-marketplace": "electronics",
      vinted: "2994",
      sellpy: "Ting > Hjemmeelektronik",
      "rodekors-genbrug": "294960660654",
      dab: "elektronik-1",
    },
  },
  {
    key: "computere",
    name: "Computere",
    sites: {
      dba: "1.93.3215",
      guloggratis: "elektronik/computer",
      "facebook-marketplace": "electronics",
      vinted: "3564",
      sellpy: "Ting > Hjemmeelektronik > Computere & Tilbehør",
      dab: "it-udstyr",
    },
  },
  {
    key: "telefoner",
    name: "Mobiltelefoner",
    sites: {
      dba: "1.93.3217",
      guloggratis: "elektronik/telefon",
      "facebook-marketplace": "electronics",
      vinted: "3565",
      sellpy: "Ting > Hjemmeelektronik > Mobil & Wearables",
    },
  },
  {
    key: "tv-lyd",
    name: "TV og lyd",
    sites: {
      dba: "1.93.3906",
      guloggratis: "elektronik/lyd-og-billede",
      "facebook-marketplace": "electronics",
      vinted: "2994",
      sellpy: "Ting > Hjemmeelektronik > Lyd & Billede",
    },
  },
  {
    key: "spil",
    name: "Videospil og konsoller",
    sites: {
      dba: "1.93.3905",
      guloggratis: "elektronik/spil-og-konsoller",
      "facebook-marketplace": "entertainment",
      vinted: "3002",
      sellpy: "Ting > Medie & Spil > Konsol- & Computerspil",
    },
  },
  {
    key: "hvidevarer",
    name: "Hvidevarer",
    sites: {
      dba: "1.93.3907",
      guloggratis: "elektronik/hvidevarer",
      genbyg: "vvs-koekken/brugt-koekken/brugte-harde-hvidevarer",
    },
  },
  {
    key: "koekken",
    name: "Køkkenudstyr og service",
    sites: {
      dba: "1.78.5223",
      guloggratis: "bolig-og-have/indretning/kokken",
      "facebook-marketplace": "home",
      vinted: "1918",
      sellpy: "Ting > Husholdning",
      "rodekors-genbrug": "294960791726",
      dab: "kokken-bad",
    },
  },
  {
    key: "belysning",
    name: "Lamper og belysning",
    sites: {
      dba: "1.78.5181",
      guloggratis: "bolig-og-have/indretning/lamper-og-belysning",
      "facebook-marketplace": "home",
      vinted: "3834",
      sellpy: "Ting > Indretning > Belysning",
      "rodekors-genbrug": "294960300206",
      genbyg: "lamper-og-brugte-elartikler/lamper-belysning/brugte-lamper",
      dab: "belysning",
    },
  },
  {
    key: "boligtilbehoer",
    name: "Boligtilbehør og pynt",
    sites: {
      dba: "1.78.5222",
      guloggratis: "bolig-og-have/indretning/boligtilbehor",
      "facebook-marketplace": "home",
      vinted: "1934",
      sellpy: "Ting > Indretning",
      "rodekors-genbrug": "603224211787",
    },
  },
  {
    key: "have",
    name: "Have",
    sites: {
      dba: "1.67.3901",
      guloggratis: "bolig-og-have/have",
      "facebook-marketplace": "garden",
      vinted: "3812",
      sellpy: "Ting > Husholdning > Have",
      dab: "hus-have",
      klaravik: "gronne-omrader",
    },
  },
  {
    key: "vaerktoej",
    name: "Værktøj",
    sites: {
      dba: "1.67.5219",
      guloggratis: "vaerktoj-og-byggematerialer/vaerktoj",
      vinted: "3811",
      sellpy: "Ting > Fritid > Byggeri og Værktøj",
      dab: "vaerktoj-1",
      klaravik: "industri-og-vaerksted",
    },
  },
  {
    key: "byggematerialer",
    name: "Byggematerialer",
    sites: {
      dba: "1.67.3899",
      guloggratis: "vaerktoj-og-byggematerialer/byggematerialer",
      "rodekors-genbrug": "665228280188",
      genbyg: WHOLE_SITE,
      dab: "byggematerialer-1",
      klaravik: "byggeri/byggematerialer",
    },
  },
  {
    key: "sport",
    name: "Sport og fitness",
    sites: {
      dba: "0.69",
      guloggratis: "sport-og-fritid",
      "facebook-marketplace": "sports",
      vinted: "4332",
      sellpy: "Ting > Fritid > Sport",
      "rodekors-genbrug": "295221231790",
      boerneloppen: "sport-fritid",
      dab: "sport-fritid-1",
    },
  },
  {
    key: "friluftsliv",
    name: "Friluftsliv og camping",
    sites: {
      dba: "1.69.3964",
      guloggratis: "camping/campingtilbehor",
      vinted: "4335",
      sellpy: "Ting > Fritid > Friluftsliv",
      boerneloppen: "sport-fritid/outdoor",
    },
  },
  {
    key: "boeger",
    name: "Bøger",
    sites: {
      dba: "1.86.5209",
      guloggratis: "underholdning-og-laering/boger",
      "facebook-marketplace": "entertainment",
      vinted: "2312",
      sellpy: "Ting > Medie & Spil > Bøger & Magasiner",
      "rodekors-genbrug": "295221100718",
      boerneloppen: "legetoj-boger/boeger",
    },
  },
  {
    key: "musik-film",
    name: "Musik og film",
    sites: {
      dba: "1.86.3922",
      guloggratis: "underholdning-og-laering",
      "facebook-marketplace": "entertainment",
      vinted: "2309",
      sellpy: "Ting > Medie & Spil",
      "rodekors-genbrug": "295221199022",
    },
  },
  {
    key: "musikinstrumenter",
    name: "Musikinstrumenter",
    sites: {
      dba: "1.86.92",
      guloggratis: "sport-og-fritid/musikinstrumenter",
      "facebook-marketplace": "instruments",
      vinted: "4825",
    },
  },
  {
    key: "kunst-antik",
    name: "Kunst og antik",
    sites: {
      dba: "0.76",
      guloggratis: "bolig-og-have/indretning/billeder-og-malerier",
      "rodekors-genbrug": "294960758958",
      dab: "kunst",
    },
  },
  {
    key: "samleobjekter",
    name: "Samleobjekter",
    sites: {
      dba: "1.86.285",
      guloggratis: "diverse/samleobjekter",
      vinted: "4824",
      sellpy: "Ting > Fritid > Samlerobjekter",
    },
  },
  {
    key: "dyr",
    name: "Dyr og dyreudstyr",
    sites: {
      dba: "0.77",
      guloggratis: "dyr",
      "facebook-marketplace": "pets",
      vinted: "5106",
      sellpy: "Ting > Fritid > Husdyr",
    },
  },
  {
    key: "biler",
    name: "Biler",
    sites: {
      dba: "mobility:car",
      guloggratis: "biler-og-koeretoejer/personbiler",
      bilbasen: "Car",
      dab: "koretojer-1",
      klaravik: "koretojer/lette-koretojer",
    },
  },
  {
    key: "varebiler",
    name: "Varebiler",
    sites: {
      dba: "mobility:van",
      guloggratis: "biler-og-koeretoejer/varebiler",
      bilbasen: "Van",
      dab: "koretojer-1",
      klaravik: "koretojer/lette-koretojer",
    },
  },
  {
    key: "mc",
    name: "Motorcykler",
    sites: {
      dba: "mobility:mc",
      guloggratis: "biler-og-koeretoejer/motorcykler",
    },
  },
  {
    key: "knallerter",
    name: "Knallerter og scootere",
    sites: {
      dba: "mobility:scooter",
      guloggratis: "biler-og-koeretoejer/knallerter-og-scootere",
    },
  },
  {
    key: "atv",
    name: "ATV",
    sites: {
      dba: "mobility:atv",
      guloggratis: "biler-og-koeretoejer/crosser-atv-og-gokart",
    },
  },
  {
    key: "baade",
    name: "Både",
    sites: {
      dba: "mobility:boat",
      guloggratis: "baade-og-tilbehor/baade",
      klaravik: "koretojer/bade-og-maritimt-udstyr",
    },
  },
  {
    key: "campingvogne",
    name: "Campingvogne",
    sites: {
      dba: "mobility:caravan",
      guloggratis: "camping/campingvogne",
    },
  },
  {
    key: "autocampere",
    name: "Autocampere",
    sites: {
      dba: "mobility:motorhome",
      guloggratis: "camping/autocampere",
      bilbasen: "Autocamper",
    },
  },
  {
    key: "bil-tilbehoer",
    name: "Bil-, MC- og bådudstyr",
    sites: {
      dba: "0.90",
      guloggratis: "biler-og-koeretoejer/biltilbehoer-og-reservedele",
      sellpy: "Ting > Fritid > Køretøj",
    },
  },
  {
    key: "maskiner",
    name: "Maskiner og erhvervsudstyr",
    sites: {
      dba: "0.91",
      guloggratis: "maskiner",
      klaravik: WHOLE_SITE,
    },
  },
];

/** The site's id for a key: a category id, WHOLE_SITE, or null when the site has nothing close. */
export function siteCategory(key: string, site: SiteName): string | null {
  return CATEGORIES.find((c) => c.key === key)?.sites[site] ?? null;
}

/** The key's full map, with null for every site that has no mapping, as `categories` prints it. */
export function fullSites(c: Category): Record<SiteName, string | null> {
  return Object.fromEntries(SITES.map((s) => [s, c.sites[s] ?? null])) as Record<SiteName, string | null>;
}

// Vinted's and Facebook's ids do not name their parent, so the ones used above are listed here.
const VINTED_PARENTS: Record<string, string | null> = {
  "1193": null,
  "1499": "1193",
  "4": "1904",
  "2050": "5",
  "2994": null,
  "3564": "2994",
  "3565": "2994",
  "3002": "2994",
  "1918": null,
  "1934": "1918",
  "3834": "1934",
  "3811": "1918",
  "3812": "1918",
  "5106": "1918",
  "4332": null,
  "4333": "4332",
  "4335": "4332",
  "2309": null,
  "2312": "2309",
  "4824": null,
  "4825": "4824",
};
const FACEBOOK_PARENTS: Record<string, string> = {
  toys: "family",
  pets: "family",
  bicycles: "hobbies",
  instruments: "hobbies",
  sports: "hobbies",
  garden: "home",
  furniture: "home",
};

/** The parent the site's `category list --parent` lists the id under; null for its top level. */
export function parentOf(site: SiteName, id: string): string | null {
  switch (site) {
    case "dba": {
      if (id.startsWith("mobility:")) return null; // vehicle types: top level, no children
      // 0.<cat> top, 1.<cat>.<sub>, 2.<cat>.<sub>.<product>: the first digit is the level.
      const parts = id.split(".");
      return parts[0] === "0" ? null : [String(Number(parts[0]) - 1), ...parts.slice(1, -1)].join(".");
    }
    case "sellpy": {
      const i = id.lastIndexOf(" > ");
      return i < 0 ? null : id.slice(0, i);
    }
    case "vinted":
      if (!(id in VINTED_PARENTS)) throw new Error(`vinted id ${id} has no parent in VINTED_PARENTS`);
      return VINTED_PARENTS[id]!;
    case "facebook-marketplace":
      return FACEBOOK_PARENTS[id] ?? null;
    case "rodekors-genbrug":
    case "dab":
      return null; // flat lists
    default: {
      // URL paths: guloggratis, boerneloppen, genbyg, klaravik; bilbasen's type/make/model
      const i = id.lastIndexOf("/");
      return i < 0 ? null : id.slice(0, i);
    }
  }
}

/** Every mapped id (not WHOLE_SITE) with its key, per site. */
export function mappedIds(): { key: string; site: SiteName; id: string }[] {
  return CATEGORIES.flatMap((c) =>
    SITES.flatMap((site) => {
      const id = c.sites[site];
      return id && id !== WHOLE_SITE ? [{ key: c.key, site, id }] : [];
    }),
  );
}
