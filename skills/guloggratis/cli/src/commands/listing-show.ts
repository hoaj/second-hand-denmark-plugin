import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import GetListing from "../operations/GetListing";
import { SITE, absolute, categoryId, condition, kroner, listingId, title } from "../lib/guloggratis";

export default defineCommand({
  name: "listing show",
  summary: "One listing: price, description, condition, place, date, pictures, category, whether it is sold, and its fields",
  args: z.object({
    id: z.string().min(1).describe("the listing's id (a UUID) as `listing search` prints it, or its link (www.guloggratis.dk/annonce/<id>/<slug>)"),
  }),
  uses: [GetListing],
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
    images: z.array(z.string().min(1)),
    category: z.string().nullable(),
    sold: z.boolean().nullable(),
    attributes: z.array(z.object({ name: z.string().min(1), value: z.string() })),
  }),
  run: async ({ id }, { call }) => {
    const uuid = listingId(id);
    if (!uuid) inputFailure("--id takes a listing id (a UUID) or a www.guloggratis.dk/annonce/... link.");
    const l = (await call(GetListing, { id: uuid })).data.listing;
    if (!l) inputFailure(`No listing with id ${uuid}: it may have been removed. Run \`listing search\` to find listings.`);
    const fields = (l.listingFields ?? []).filter((f) => f.field && f.value != null && f.value !== "");
    const status = l.status ?? "";
    const slugged = fields.map((f) => ({ slug: f.field!.slug, value: f.value }));
    return {
      site: SITE,
      id: l.id,
      url: absolute(l.url),
      title: title(l.title, slugged),
      priceDKK: kroner(l.price?.raw),
      description: l.description,
      condition: condition(slugged),
      location: [l.zipcode, l.city].filter(Boolean).join(" ") || null,
      publishedAt: l.draftFinishedAt,
      images: (l.images ?? []).flatMap((i) => (i.url ? [i.url] : [])),
      category: l.leafCategory ? categoryId(l.leafCategory.url) : null,
      sold: status.startsWith("Sold") ? true : status === "Active" ? false : null,
      attributes: fields.map((f) => ({ name: f.field!.title, value: f.value! })),
    };
  },
});
