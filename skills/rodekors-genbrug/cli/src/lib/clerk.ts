// Shared by the commands: what they ask Clerk for, and how a Clerk product becomes a listing.
import type { z } from "zod";
import type { CommandCtx } from "../runtime/command";
import { Failure } from "../runtime/envelope";
import type searchProducts from "../operations/searchProducts";

export const SITE = "rodekors-genbrug";
export const SHOP = "https://rodekorsgenbrug.dk";

/** The attributes a search asks for. Clerk sends only what is asked; no attribute names a person. */
export const LISTING_ATTRIBUTES = ["id", "handle", "name", "price", "url", "image", "vendor", "ny_stand", "levering_eller_afhentning", "created_at", "stock"];
export const SHOW_ATTRIBUTES = [...LISTING_ATTRIBUTES, "description", "images", "type", "color", "stoerrelse"];

export type Product = z.infer<typeof searchProducts.response>["results"]["products"]["result"][number];

/** A Clerk string value, or null when it is missing or blank. */
export const text = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** levering_eller_afhentning: "Levering" and "Afhentning og levering" ship; "Afhentning" is Click & Collect only. */
export const ships = (mode: string | null | undefined) => (text(mode) ? /levering/i.test(mode!) : null);

/** created_at is Unix seconds. */
export const iso = (seconds: number | null | undefined) => (typeof seconds === "number" && seconds > 0 ? new Date(seconds * 1000).toISOString() : null);

export const productUrl = (p: Product) => (p.url ? new URL(p.url, SHOP).href : `${SHOP}/products/${p.handle}`);

export function toListing(p: Product) {
  return {
    id: String(p.id),
    url: productUrl(p),
    title: text(p.name) ?? p.handle ?? "",
    priceDKK: typeof p.price === "number" ? p.price : null,
    // The Red Cross shop that holds the item, with its town and shop number ("Røde Kors Tarm (655)"); --shop takes it.
    location: text(p.vendor),
    publishedAt: iso(p.created_at),
    imageUrl: text(p.image),
    condition: text(p.ny_stand),
    sellerType: "business" as const,
    shipping: ships(p.levering_eller_afhentning),
  };
}

/** A string for Clerk's filter language, in double quotes (callers refuse `"` and `\` in it). */
export const quoted = (s: string) => `"${s}"`;

/**
 * Sends a Clerk call with the session's key. A key Clerk no longer takes (401) makes the runtime rerun bootstrap, which
 * saves the front page's new key, but its retry resends the variables it was given, old key and all. So when the call
 * fails and bootstrap has saved another key, it is sent once more with that one (bootstrap runs at most once a run, so
 * a 401 to the new key ends as Drift).
 */
export async function withKey<T>(session: CommandCtx["session"], send: (key: string) => Promise<T>): Promise<T> {
  const key = session.ids.clerkKey!;
  try {
    return await send(key);
  } catch (e) {
    const fresh = session.ids.clerkKey;
    if (!(e instanceof Failure) || e.kind !== "drift" || !fresh || fresh === key) throw e;
    return send(fresh);
  }
}
