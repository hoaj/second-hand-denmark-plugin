// A seller's own words may hold their phone number or e-mail, and a vehicle's description its registration or chassis
// number, which lead to the owner: none of them may leave the CLI. The phone rule matches the bilbasen skill's, but keeps dates.

// A Danish phone number: eight digits, alone or in groups of two or four (12345678, 12 34 56 78, 1234-5678), with or
// without +45 or 0045 in front.
const PHONE = /(?<![\d+])(?:(?:\+|00)45[\s.-]?)?\d{2}(?:[\s.-]?\d{2}){3}(?!\d)/g;
// Eight digits that are not a number to remove: two years joined into a span (2015-2018), or a date (12.07.2005).
const NOT_PHONE = /^(?:(?:19|20)\d\d-(?:19|20)\d\d|\d\d[.-]\d\d[.-](?:19|20)\d\d)$/;
// Or a span with a unit after it: "ca. 1200-1400 kg", "3000-3500 omdr.".
const SPAN = /^\d{4}-\d{4}$/;
const UNIT = /^ ?(?:kg|km|kr|cm|mm|m|hk|kw|l|liter|timer|t|omdr)\b/i;
// Letters beyond ASCII too: a local part like sælger@ would otherwise lose only its "lger".
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;
// A Danish number plate: two letters and five digits (DM90393, AB 12 345).
const PLATE = /\b[A-Z]{2} ?\d{2} ?\d{3}\b/g;
// A chassis number (VIN): 17 letters and digits, both among them, never I, O or Q.
const VIN = /\b(?=[A-HJ-NPR-Z0-9]*\d)(?=[A-HJ-NPR-Z0-9]*[A-HJ-NPR-Z])[A-HJ-NPR-Z0-9]{17}\b/g;
// A line that names one of them, whatever form the number takes: "Registreringsnummer: DM90393", "Reg.nr. AB12345",
// "Stelnummer: ...", "VIN: ...". "Første registrering: 12.07.2005" is not one.
const ID_LINE = /registreringsn(?:ummer|r)|\breg\.? ?nr|stel-?n(?:ummer|r)/i;
const VIN_LINE = /\bVIN\b/;

/** The text with phone numbers and e-mail addresses replaced by a placeholder. */
const redactContact = (text: string) =>
  text
    .replace(EMAIL, "[e-mail fjernet]")
    .replace(PHONE, (m, at: number, all: string) =>
      NOT_PHONE.test(m) || (SPAN.test(m) && UNIT.test(all.slice(at + m.length))) ? m : "[telefon fjernet]",
    );

/** A description's lines as one text, without lines naming a registration or chassis number, and with contacts, plates and VINs redacted. */
export function redactDescription(lines: string[] | null): string | null {
  const kept = (lines ?? [])
    .filter((l) => !ID_LINE.test(l) && !VIN_LINE.test(l))
    .map((l) => redactContact(l).replace(PLATE, "[reg.nr. fjernet]").replace(VIN, "[stelnummer fjernet]"));
  return kept.length > 0 ? kept.join("\n") : null;
}
