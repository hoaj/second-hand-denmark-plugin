// A private seller's own words may hold their phone number or e-mail: neither may leave the CLI.

// A Danish phone number: eight digits, alone or in groups of two or four (12345678, 12 34 56 78, 1234-5678), with or
// without +45 or 0045 in front.
const PHONE = /(?<![\d+])(?:(?:\+|00)45[\s.-]?)?\d{2}(?:[\s.-]?\d{2}){3}(?!\d)/g;
// A span of years (2015-2018) and a date (29.03.2029, 2026.11.10, 10-11-2026) also have eight digits: they stay.
const NOT_PHONE = [
  /^(?:19|20)\d\d-(?:19|20)\d\d$/,
  /^(?:0[1-9]|[12]\d|3[01])([.-])(?:0[1-9]|1[0-2])\1(?:19|20)\d\d$/,
  /^(?:19|20)\d\d([.-])(?:0[1-9]|1[0-2])\1(?:0[1-9]|[12]\d|3[01])$/,
];
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;

/** The text with phone numbers and e-mail addresses replaced by a placeholder. */
export const redactContact = (text: string) =>
  text.replace(EMAIL, "[e-mail fjernet]").replace(PHONE, (m) => (NOT_PHONE.some((r) => r.test(m)) ? m : "[telefon fjernet]"));
