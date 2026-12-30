// Sellpy's Danish Algolia indexes and the item fields the commands read, shared by the Operations and commands.
// Only these fields are asked for (attributesToRetrieve) and nothing is highlighted, so the seller id (`user`),
// bag and store ids never leave Algolia.
import { z } from "zod";

export const SITE = "https://www.sellpy.dk";

/** One index per sort order, as config.prod's algolia.locales.da names them. */
export const INDEX = {
  relevance: "prod_marketItem_da_relevance",
  newest: "prod_marketItem_da_saleStartedAt_desc",
  "price-asc": "prod_marketItem_da_price_asc",
  "price-desc": "prod_marketItem_da_price_desc_virtual",
} as const;

/** The site's own base filter: only items with a Danish price. */
export const BASE_FILTER = "price_DK.amount > 0";

/** The category tree's levels: categories.lvl0 ("Kvinder") to categories.lvl3 ("Kvinder > Tøj > Jakker & Overtøj > Jakker"). */
export const SEP = " > ";
export const MAX_LEVEL = 3;
export const levelOf = (path: string) => path.split(SEP).length - 1;

export const ATTRIBUTES = [
  "objectID",
  "metadata.brand",
  "metadata.type",
  "metadata.model",
  "metadata.size",
  "metadata.condition",
  "metadata.color",
  "metadata.material",
  "metadata.pattern",
  "metadata.season",
  "metadata.demography",
  "metadata.sleeveLength",
  "metadata.fabric",
  "metadata.details",
  "metadata.measurement",
  "metadata.defects",
  "metadata.sellerComment",
  "titleOutputOrder",
  "images",
  "categories",
  "price_DK",
  "priceDrop_DK",
  "saleStartedAt",
  "isForSale",
  "isReserved",
  "p2p",
];

/** Read-only request options sent with every search: no highlighting, and no entry in Sellpy's search analytics. */
export const QUIET = { attributesToRetrieve: ATTRIBUTES, attributesToHighlight: [] as string[], attributesToSnippet: [] as string[], analytics: false, clickAnalytics: false };

const words = z.array(z.string()).optional();
const money = z.object({ amount: z.number() });

export const item = z.object({
  objectID: z.string().min(1),
  metadata: z.object({
    brand: z.string().optional(),
    type: z.string().optional(),
    model: z.string().optional(),
    size: z.string().optional(),
    condition: z.string().optional(),
    color: words,
    material: words,
    pattern: z.string().optional(),
    season: words,
    demography: z.string().optional(),
    sleeveLength: z.string().optional(),
    fabric: z.string().optional(),
    details: words,
    measurement: z.record(z.string(), z.number()).optional(),
    defects: z.array(z.object({ type: z.string(), location: z.string().optional() })).optional(),
    sellerComment: z.string().optional(),
  }),
  titleOutputOrder: z.array(z.string()).optional(),
  images: z.array(z.string()).optional(),
  categories: z.object({ lvl0: words, lvl1: words, lvl2: words, lvl3: words }).optional(),
  price_DK: money.nullable().optional(),
  priceDrop_DK: z.object({ oldPrice: money }).nullable().optional(),
  saleStartedAt: z.number().nullable().optional(),
  isForSale: z.boolean().optional(),
  isReserved: z.boolean().optional(),
  p2p: z.boolean().optional(),
});
export type Item = z.infer<typeof item>;

/** A size code as the site shows it: WMN-INT-M → M, WMN-EU-38 → EU 38, CHILD-CM-104 → 104 cm; NO SIZE → null. */
export function sizeLabel(code: string | undefined): string | null {
  if (!code || code === "NO SIZE") return null;
  const m = code.match(/^[A-Z]+-([A-Z]+)-(.+)$/);
  if (!m) return code;
  const [, system, value] = m;
  if (system === "INT") return value!;
  if (system === "CM") return `${value} cm`;
  return `${system} ${value}`;
}

/** The title the site builds: the metadata fields titleOutputOrder names (brand, type, model, size), in that order. */
export function title(i: Item): string {
  const order = i.titleOutputOrder?.length ? i.titleOutputOrder : ["brand", "type", "model"];
  const parts = order.map((key) => (key === "size" ? sizeLabel(i.metadata.size) : (i.metadata as Record<string, unknown>)[key])).filter((v): v is string => typeof v === "string" && v.trim() !== "");
  return parts.join(" ").trim();
}

export const url = (id: string) => `${SITE}/item/${id}`;
/** price_DK is in øre. */
export const kroner = (m: { amount: number } | null | undefined) => (m ? m.amount / 100 : null);
export const iso = (ms: number | null | undefined) => (typeof ms === "number" ? new Date(ms).toISOString() : null);
/** Sellpy sells every item itself (a business reseller); p2p items are sold by a private person through Sellpy. */
export const sellerType = (i: Item) => (i.p2p ? ("private" as const) : ("business" as const));

/** The deepest category path an item carries ("Kvinder > Tøj > Jakker & Overtøj > Jakker"). */
export function categoryPath(i: Item): string | null {
  for (let l = MAX_LEVEL; l >= 0; l--) {
    const p = i.categories?.[`lvl${l}` as "lvl0"]?.[0];
    if (p) return p;
  }
  return null;
}

/** An Algolia facet filter value, escaped so a leading "-" is no negation. */
export const facet = (attr: string, value: string) => `${attr}:${value.startsWith("-") ? `\\${value}` : value}`;
