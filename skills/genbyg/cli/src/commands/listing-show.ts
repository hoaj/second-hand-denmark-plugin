import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import getListing2 from "../operations/getListing2";
import getListing3 from "../operations/getListing3";
import getListing4 from "../operations/getListing4";
import { categoryId, ORIGIN, parsePrice, productPath, segmentVars, SITE, WAREHOUSE } from "../lib/genbyg";

const showByDepth: Record<number, typeof getListing4> = { 2: getListing2 as typeof getListing4, 3: getListing3 as typeof getListing4, 4: getListing4 };
const notFound = "No listing with that --id on Genbyg (sold, or never there): run `listing search` to see the ids.";

/** "https://schema.org/UsedCondition" → "used". */
const condition = (c: string | null | undefined) => {
  const name = c?.split("/").pop()?.replace(/Condition$/, "");
  return name ? name.toLowerCase() : null;
};

export default defineCommand({
  name: "listing show",
  summary: "One Genbyg listing with its description, specifications (sizes and more), images and stock",
  args: z.object({
    id: z.string().min(1).describe("the product number (Varenr.) or the listing's URL, as `listing search` prints them"),
  }),
  uses: [searchListings, getListing2, getListing3, getListing4],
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
  run: async ({ id: input }, { call }) => {
    // A product's page needs its category path, which moves when Genbyg re-files it: look the number up in
    // the site's search (which takes a product number), and use the path it gives.
    const id = /^\d+$/.test(input.trim()) ? input.trim() : productPath(input)?.id;
    if (!id) inputFailure("--id takes a product number (Varenr.) or a Genbyg listing URL.");
    const found = await call(searchListings, { q: id!, specWidth: "", specHeight: "", specThickness: "", sorting: "0", page: "1" });
    const hit = found.items.find((c) => productPath(c.url)?.id === id || c.varenr?.match(/\d+/)?.[0] === id);
    const path = hit ? productPath(hit.url) : null;
    if (!path) inputFailure(notFound);
    const op = showByDepth[path!.category.length];
    if (!op) inputFailure(notFound);
    const p = await call(op!, { ...(segmentVars(path!.category) as { c1: string; c2: string; c3: string; c4: string }), id: path!.id, slug: path!.slug });

    const ld = p.jsonLd;
    const availability = ld.offers.availability?.split("/").pop() ?? null;
    const attributes = p.specs.flatMap((s) => {
      const m = (s.long ?? s.text).match(/^([^:]+):\s*(.*)$/);
      return m ? [{ name: m[1]!.trim(), value: m[2]!.trim() }] : [];
    });
    // "1 stk Amager": the quantity first, then where it is.
    const places = p.stock.map((s) => s.replace(/^\s*\d+\s*stk\.?\s*/i, "").trim()).filter(Boolean);
    const price = typeof ld.offers.price === "number" ? ld.offers.price : ld.offers.price ? Number(ld.offers.price) : null;
    return {
      site: SITE,
      id: path!.id,
      url: `${ORIGIN}/${path!.category.join("/")}/${path!.id}/${path!.slug}`,
      title: ld.name,
      priceDKK: price !== null && Number.isFinite(price) ? price : parsePrice(hit!.price),
      description: ld.description?.trim() || null,
      condition: condition(ld.offers.itemCondition),
      location: places.length > 0 ? [...new Set(places)].join(", ") : WAREHOUSE,
      publishedAt: null,
      images: [...new Set(p.images.map((i) => new URL(i, ORIGIN).href))],
      category: categoryId(path!.category.join("/")),
      sold: availability === null ? null : !/InStock|LimitedAvailability|PreOrder|InStoreOnly|OnlineOnly/i.test(availability),
      attributes,
    };
  },
});
