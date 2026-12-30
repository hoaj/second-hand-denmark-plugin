// Shared by the vinted commands.
export const SITE = "vinted";
export const ORIGIN = "https://www.vinted.dk";

/** A site path ("/items/1-x") or URL as an absolute URL on vinted.dk. */
export const absolute = (url: string): string => new URL(url, ORIGIN).href;

/** "53,96 kr." or "1.234,50 kr." → 53.96 / 1234.5; null when the text holds no amount. */
export function kroner(text: string | null | undefined): number | null {
  const m = text && /(\d[\d.]*)(?:,(\d+))?\s*kr/.exec(text);
  return m ? Number(`${m[1]!.replace(/\./g, "")}.${m[2] ?? "0"}`) : null;
}
