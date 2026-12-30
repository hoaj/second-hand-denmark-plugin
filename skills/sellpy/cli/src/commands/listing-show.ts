import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getItems from "../operations/getItems";
import { ATTRIBUTES, categoryPath, INDEX, iso, kroner, sizeLabel, title, url, type Item } from "../lib/sellpy";

/** An item id, or a sellpy.dk/item/<id> URL. */
function itemId(raw: string): string {
  const s = raw.trim();
  const fromUrl = s.match(/^https?:\/\/(?:www\.)?sellpy\.[a-z]+\/item\/([A-Za-z0-9]+)/);
  if (fromUrl) return fromUrl[1]!;
  if (/^[A-Za-z0-9]{6,20}$/.test(s)) return s;
  return inputFailure("--id takes an item id (tzyFBouKRr) or a https://www.sellpy.dk/item/<id> URL.");
}

const list = (v: string[] | undefined) => (v && v.length > 0 ? v.join(", ") : undefined);

function attributes(i: Item): { name: string; value: string }[] {
  const m = i.metadata;
  const rows: [string, string | undefined][] = [
    ["Mærke", m.brand],
    ["Type", m.type],
    ["Model", m.model],
    ["Størrelse", sizeLabel(m.size) ?? undefined],
    ["Stand", m.condition],
    ["Farve", list(m.color)],
    ["Materiale", list(m.material)],
    ["Stof", m.fabric],
    ["Mønster", m.pattern],
    ["Sæson", list(m.season)],
    ["Målgruppe", m.demography],
    ["Ærmelængde", m.sleeveLength],
    ["Detaljer", list(m.details)],
    ...Object.entries(m.measurement ?? {}).map(([k, cm]): [string, string] => [k.replace(/InCm$/, ""), `${cm} cm`]),
    ...(m.defects ?? []).map((d): [string, string] => ["Fejl", d.location ? `${d.type} (${d.location})` : d.type]),
    ["Tidligere pris", i.priceDrop_DK ? `${kroner(i.priceDrop_DK.oldPrice)} kr.` : undefined],
    ["Reserveret", i.isReserved ? "ja" : undefined],
  ];
  return rows.filter((r): r is [string, string] => typeof r[1] === "string" && r[1] !== "").map(([name, value]) => ({ name, value }));
}

export default defineCommand({
  name: "listing show",
  summary: "One Sellpy listing: price, condition, all photos, category, brand, size, measurements and whether it is sold",
  args: z.object({ id: z.string().min(1).describe("item id, as `listing search` prints it, or its https://www.sellpy.dk/item/<id> URL") }),
  uses: [getItems],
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
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string().min(1) })),
  }),
  run: async (args, { call }) => {
    const id = itemId(args.id);
    // Algolia answers an id it lacks with a null result, not a 404.
    const r = await call(getItems, { requests: [{ indexName: INDEX.newest, objectID: id, attributesToRetrieve: ATTRIBUTES }] });
    const i = r.results[0];
    if (!i) return inputFailure("No Sellpy listing with that --id.");
    const category = categoryPath(i);
    return {
      site: "sellpy",
      id: i.objectID,
      url: url(i.objectID),
      title: title(i) || category?.split(" > ").pop() || i.objectID,
      priceDKK: kroner(i.price_DK),
      description: i.metadata.sellerComment?.trim() || null,
      condition: i.metadata.condition ?? null,
      location: null,
      publishedAt: iso(i.saleStartedAt),
      images: i.images ?? [],
      category,
      sold: typeof i.isForSale === "boolean" ? !i.isForSale : null,
      attributes: attributes(i),
    };
  },
});
