import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import getProduct from "../operations/getProduct";
import { kroner, store } from "../lib/webshop";

/** The product number from an id (68447190) or a boerneloppen.dk URL (/webshop/<cat>/<sub>/<slug>-68447190, /webshop/produkt/68447190). */
function productId(input: string): string | undefined {
  const s = input.trim();
  if (/^\d+$/.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return undefined;
  }
  if (!/(^|\.)boerneloppen\.dk$/.test(url.hostname)) return undefined;
  return /^\/webshop\/(?:produkt\/|.*-)(\d+)\/?$/.exec(url.pathname)?.[1];
}

const CONDITION: Record<string, string> = { UsedCondition: "used", NewCondition: "new", RefurbishedCondition: "refurbished", DamagedCondition: "damaged" };

export default defineCommand({
  name: "listing show",
  summary: "One webshop listing: title, price, description, condition, store, images, category, size and the stand's expiry",
  args: z.object({ id: z.string().min(1).describe("the listing's id or its boerneloppen.dk URL, as `listing search` lists them") }),
  uses: [getProduct],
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
    const id = productId(args.id);
    if (!id) inputFailure("--id takes a listing's number or its boerneloppen.dk URL, as `listing search` lists them.");
    const page = await call(getProduct, { id });
    const p = page.product;
    if (page.title === null || !p?.url) inputFailure("No listing with that --id: it was sold, its stand period ended, or it never existed. Take one from `listing search`.");

    const details = page.details.flatMap((d) => {
      const at = d?.indexOf(":") ?? -1;
      return d && at > 0 ? [{ name: d.slice(0, at).trim(), value: d.slice(at + 1).trim() }] : [];
    });
    const attributes = [
      ...details.filter((d) => d.name !== "Kategori"),
      ...(page.expiry ? [{ name: "Standen udløber om", value: page.expiry }] : []),
      ...(kroner(page.originalPrice) !== null ? [{ name: "Førpris (DKK)", value: String(kroner(page.originalPrice)) }] : []),
    ];
    const price = p.offers?.price;
    const availability = p.offers?.availability?.split("/").pop();
    return {
      site: "boerneloppen",
      id,
      url: p.url,
      title: page.title,
      priceDKK: price === null || price === undefined || Number.isNaN(Number(price)) ? null : Number(price),
      description: page.description || null,
      condition: CONDITION[p.itemCondition?.split("/").pop() ?? ""] ?? null,
      location: store(page.location),
      publishedAt: null,
      images: p.image ?? [],
      category: details.find((d) => d.name === "Kategori")?.value.replace(/\s*›\s*/g, " > ") || null,
      sold: availability === "InStock" ? false : availability === "SoldOut" || availability === "OutOfStock" ? true : null,
      attributes,
    };
  },
});
