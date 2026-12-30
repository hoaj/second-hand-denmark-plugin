import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchProducts from "../operations/searchProducts";
import { SHOW_ATTRIBUTES, SITE, iso, productUrl, quoted, text, withKey } from "../lib/clerk";

const HANDLE = /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u;

/** The Clerk filter for what the user gave: a product id, a handle, or a product URL on rodekorsgenbrug.dk. */
function filterFor(given: string): string {
  const s = given.trim();
  if (/^\d+$/.test(s)) return `id = ${s}`;
  let handle = s;
  if (/^https?:\/\//i.test(s)) {
    const url = new URL(s);
    const m = /\/products\/([^/]+)\/?$/.exec(url.pathname);
    if (!/(^|\.)rodekorsgenbrug\.dk$/i.test(url.hostname) || !m) inputFailure("--id takes a listing id, or a rodekorsgenbrug.dk/products/<handle> URL.");
    handle = decodeURIComponent(m![1]!);
  }
  if (!HANDLE.test(handle)) inputFailure("--id takes a listing id, a product handle, or a rodekorsgenbrug.dk/products/<handle> URL.");
  return `handle = ${quoted(handle.toLowerCase())}`;
}

/** Clerk's image URLs are 160 px thumbnails; without the size suffix Shopify's CDN serves the full picture. */
const fullSize = (u: string) => u.replace(/_\d+x\d+(?=\.[a-z0-9]+(\?|$))/i, "");

export default defineCommand({
  name: "listing show",
  summary: "One listing in stock: description, condition, shop, delivery, size, colour and pictures",
  args: z.object({ id: z.string().min(1).describe("a listing id or URL, as `listing search` prints it (a product handle works too)") }),
  uses: [searchProducts],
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
  run: async ({ id }, { call, session }) => {
    const filter = filterFor(id);
    const r = await withKey(session, (key) => call(searchProducts, { key, query: "", attributes: SHOW_ATTRIBUTES, limit: 1, offset: 0, filter }));
    const p = r.results.products.result[0];
    // Clerk lists only items in stock, so a sold item reads the same as an id that never existed.
    if (!p) inputFailure("No listing in stock with that --id: it was sold, or never existed. Run `listing search` for the ids.");
    const images = (p!.images?.length ? p!.images : [p!.image].filter((u): u is string => Boolean(u))).map(fullSize);
    const size = Array.isArray(p!.stoerrelse) ? p!.stoerrelse.join(", ") : p!.stoerrelse;
    const attributes = [
      { name: "Type", value: text(p!.type) },
      { name: "Størrelse", value: text(size) },
      { name: "Farve", value: text(p!.color) },
      { name: "Levering eller afhentning", value: text(p!.levering_eller_afhentning) },
    ].filter((a): a is { name: string; value: string } => a.value !== null);
    return {
      site: SITE,
      id: String(p!.id),
      url: productUrl(p!),
      title: text(p!.name) ?? p!.handle ?? "",
      priceDKK: typeof p!.price === "number" ? p!.price : null,
      description: text(p!.description),
      condition: text(p!.ny_stand),
      location: text(p!.vendor),
      publishedAt: iso(p!.created_at),
      images: [...new Set(images)],
      category: text(p!.type),
      sold: typeof p!.stock === "number" ? p!.stock < 1 : false,
      attributes,
    };
  },
});
