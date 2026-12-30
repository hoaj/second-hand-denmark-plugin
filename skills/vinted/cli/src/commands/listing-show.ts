import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getItem from "../operations/getItem";
import { ORIGIN, SITE, kroner } from "../lib/vinted";

/** The item's number from an id (11365482827) or a Vinted item URL (/items/11365482827-some-title, any Vinted country). */
function itemId(input: string): string | undefined {
  const s = input.trim();
  if (/^\d+$/.test(s)) return s;
  let url: URL;
  try {
    url = new URL(s);
  } catch {
    return undefined;
  }
  if (!/(^|\.)vinted\.[a-z.]+$/.test(url.hostname)) return undefined;
  return /^\/items\/(\d+)(?:-[^/]*)?\/?$/.exec(url.pathname)?.[1];
}

// schema.org availability: InStock while it is for sale.
const SOLD = /SoldOut|OutOfStock|Discontinued/i;

export default defineCommand({
  name: "listing show",
  summary: "One Vinted listing from a seller in Denmark: title, price in kroner, description, condition, images, category, attributes and whether it is sold",
  args: z.object({ id: z.string().min(1).describe("the listing's id or its Vinted URL, as `listing search` lists them") }),
  uses: [getItem],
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
    const id = itemId(args.id);
    if (!id) inputFailure("--id takes a listing's number or its Vinted URL (/items/<number>-…), as `listing search` lists them.");
    // There is no list of every listing to check the id against first: a 404 for an id that names no listing (or one
    // taken down) is the user's input (exit 2). The daily check calls the Operation with an id from a search, so a moved
    // page stays Drift.
    const page = await call(getItem, { id }).catch((e) => {
      if (e instanceof Failure && e.kind === "drift" && /:http::(404|410)$/.test(e.fingerprint ?? "")) inputFailure("No listing with that --id: it never existed or was taken down. Take one from `listing search`.");
      throw e;
    });
    // Sellers in Denmark only: their listings are priced in kroner, every other country's in its own currency.
    if (page.ld.offers.priceCurrency !== "DKK") inputFailure("That listing's seller is not in Denmark, and this skill shows only listings from Denmark. Take one from `listing search`.");
    const attributes = page.attributes.flatMap((a) => (a.value ? [{ name: a.name, value: a.value }] : []));
    const brand = page.ld.brand?.name?.trim();
    if (brand) attributes.unshift({ name: "Varemærke", value: brand });
    const availability = page.ld.offers?.availability;
    const crumbs = page.crumbs.map((c) => c.trim()).filter(Boolean);
    return {
      site: SITE,
      id,
      url: page.url ?? `${ORIGIN}/items/${id}`,
      title: page.ld.name,
      priceDKK: kroner(page.price),
      description: page.ld.description?.trim() || null,
      condition: attributes.find((a) => a.name === "Artiklens stand")?.value ?? null,
      // The page names no place for the seller, only (by its currency) that they are in Denmark.
      location: null,
      // The page gives only a relative upload time ("for en time siden"), kept in attributes as "Uploadet".
      publishedAt: null,
      images: [...new Set(page.images)],
      category: crumbs.length ? crumbs.join(" > ") : (page.ld.category ?? null),
      sold: availability ? SOLD.test(availability) : null,
      attributes,
    };
  },
});
