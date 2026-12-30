// Facebook's pages carry their data as Relay preloaded JSON in <script type="application/json"> tags, nested deep in
// `require` arrays whose layout changes often. So the Contracts find what they read by key, anywhere in those scripts,
// never by a fixed path (seller data sits next to it and is never read).

/** Every object in `docs`, depth first. */
export function* objects(value: unknown): Generator<Record<string, unknown>> {
  if (Array.isArray(value)) {
    for (const v of value) yield* objects(v);
  } else if (value !== null && typeof value === "object") {
    const o = value as Record<string, unknown>;
    yield o;
    for (const v of Object.values(o)) yield* objects(v);
  }
}

/** Every value held under `key` in `docs`, in page order. */
export function valuesOf(docs: unknown, key: string): unknown[] {
  const out: unknown[] = [];
  for (const o of objects(docs)) if (key in o && o[key] !== undefined) out.push(o[key]);
  return out;
}

/** The page's route ("comet.fbweb.CometErrorRoute" for an item that does not exist), or null. */
export const routeName = (docs: unknown): string | null => {
  const name = valuesOf(docs, "canonicalRouteName").find((v) => typeof v === "string");
  return typeof name === "string" ? name : null;
};

/** Objects merged key by key, the first value that is not null winning: one listing split over several queries. */
export function merged(parts: Record<string, unknown>[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of parts) for (const [k, v] of Object.entries(p)) if (out[k] === undefined || out[k] === null) out[k] = v;
  return out;
}

/** Seconds since 1970 as ISO 8601, or null. */
export const isoFromSeconds = (s: number | null | undefined): string | null => (typeof s === "number" && s > 0 ? new Date(s * 1000).toISOString() : null);

/** A listing's address. */
export const listingUrl = (id: string) => `https://www.facebook.com/marketplace/item/${id}/`;

/** Whole kroner from Facebook's "400.00" when the price is in DKK; null for another currency or no number. */
export function kroner(amount: string | null | undefined, currency: string | null | undefined): number | null {
  if (!amount || !currency || !/DKK|kr/i.test(currency)) return null;
  const n = Number(amount);
  return Number.isFinite(n) ? Math.round(n) : null;
}
