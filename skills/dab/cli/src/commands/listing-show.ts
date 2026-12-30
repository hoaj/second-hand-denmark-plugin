import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import getLot from "../operations/getLot";
import getLotByPath from "../operations/getLotByPath";
import { LOT_ID, SITE, endsAt, kroner } from "../lib/dab";

const HOST = /^https?:\/\/(www\.)?auktionshuset\.dk$/i;

/** The id `listing search` prints (the lot hash), a /lot/<hash> link, or a lot's own link. */
function parseId(raw: string): { id: string } | { auction: string; number: string; slug: string } | null {
  const s = raw.trim();
  if (LOT_ID.test(s)) return { id: s };
  let path: string;
  try {
    const u = new URL(s);
    if (!HOST.test(u.origin)) return null;
    path = u.pathname;
  } catch {
    return null;
  }
  const hash = path.match(/^\/lot\/([A-Za-z0-9]{10})\/?$/);
  if (hash) return { id: hash[1] };
  const lot = path.match(/^\/auktioner\/([a-z0-9-]+)\/lots\/(\d+)\/([A-Za-z0-9-]+)\/?$/);
  return lot ? { auction: lot[1], number: lot[2], slug: lot[3] } : null;
}

export default defineCommand({
  name: "listing show",
  summary: "One lot: current bid, total with VAT and buyer's fee, description, pictures, end time, auction address, viewing and pickup times, shipping",
  args: z.object({
    id: z.string().min(1).describe("the lot's id as `listing search` prints it (10 letters and digits), or its link on www.auktionshuset.dk"),
  }),
  uses: [getLot, getLotByPath],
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
    endsAt: z.string().min(1),
    totalDKK: z.number().nullable(),
  }),
  run: async ({ id }, { call }) => {
    const ref = parseId(id);
    if (!ref) inputFailure("--id takes a lot id as `listing search` prints it (10 letters and digits) or a www.auktionshuset.dk lot link.");
    // A lot link answers 404 once the lot or its auction is gone, or when it was made up: "no such lot" (exit 2), not Drift.
    const p =
      "id" in ref
        ? await call(getLot, ref)
        : await call(getLotByPath, ref).catch((e: unknown) => {
            if (e instanceof Failure && e.kind === "drift" && e.fingerprint?.endsWith(":http::404"))
              inputFailure(`No lot ${id}: it may have been removed. Run \`listing search\` to find lots.`);
            throw e;
          });
    // A hash the site does not know redirects to the lot list, a page without a lot.
    if (!p.pageUrl?.includes("/lots/") && !p.id) inputFailure(`No lot ${id}: it may have been removed. Run \`listing search\` to find lots.`);

    const heading = p.heading ?? "";
    const lotRef = heading.match(/^(A\d+\s+L\d+)\s+-\s+/);
    const bid = kroner(p.bid);
    const total = kroner(p.total);
    const closed = /\bitem-closed\b/.test(p.classes ?? "");
    const info = p.infoLabels.map((label, i) => ({ name: label, value: p.infoValues[i] ?? "" }));
    const address = info.find((x) => /adresse/i.test(x.name))?.value.replace(/\s+(DK-\d{4})/, ", $1") || null;
    const reserve = /\bitem-has_min\b/.test(p.classes ?? "")
      ? /\bitem-bid\b/.test(p.classes ?? "") && !/\bitem-bid_low\b/.test(p.classes ?? "")
        ? "opnået"
        : "ikke opnået"
      : null;
    const attributes = [
      ...(p.auction ? [{ name: "Auktion", value: p.auction }] : []),
      ...(lotRef ? [{ name: "Auktions- og lotnummer", value: lotRef[1] }] : []),
      ...(total && total > 0 ? [{ name: "Bud inkl. moms og salær (DKK)", value: String(total) }] : []),
      ...(reserve && !closed ? [{ name: "Mindstepris", value: reserve }] : []),
      // Kontakt holds a staff member's phone and e-mail: left out.
      ...info.filter((x) => x.name && !/adresse|kontakt/i.test(x.name)),
      ...p.facilities.map((f) => ({ name: "Udlevering og fragt", value: f })),
    ];
    return {
      site: SITE,
      id: p.id ?? "",
      url: p.pageUrl ?? "",
      title: lotRef ? heading.slice(lotRef[0].length).trim() : heading,
      priceDKK: bid && bid > 0 ? bid : null,
      description: p.description?.length ? p.description.join("\n") : null,
      condition: null,
      location: address,
      publishedAt: null,
      images: p.images,
      category: null,
      sold: closed ? null : false,
      attributes,
      endsAt: endsAt(p.endsEpoch) ?? "",
      totalDKK: total && total > 0 ? total : null,
    };
  },
});
