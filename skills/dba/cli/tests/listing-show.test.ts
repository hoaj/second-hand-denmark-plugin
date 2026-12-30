// listing show's own rules: a vehicle's price without a Product, and no contact details or vehicle ids in descriptions.
import { expect, test } from "bun:test";
import listingShow from "../src/commands/listing-show";
import { redactDescription } from "../src/lib/redact";

const vehiclePage = (over: object = {}) => ({
  title: "Knaus Sport 400 QD",
  priceText: "139.900 kr.",
  jsonLd: [{ "@type": "BreadcrumbList", itemListElement: [{ item: { name: "DBA" } }, { item: { name: "Campingvogn" } }] }],
  description: ["Pæn vogn.", "Ring 20000001"],
  specs: [{ name: "Registreringsnummer", value: "AB12345" }, { name: "Modelår", value: "2021" }],
  equipment: [],
  address: "Bellisvej 4, 6700 Esbjerg",
  updated: "30. dec. 2026, 11.31",
  images: [],
  ...over,
});

function show(id: string, page: object) {
  const call = async () => page;
  return listingShow.run(listingShow.args.parse({ id }), { call, session: { ids: {} }, note() {} } as any) as Promise<any>;
}

test("a vehicle page with no pictures has no Product: the price comes from the page's price text", async () => {
  const out = await show("https://www.dba.dk/mobility/item/27998873", vehiclePage());
  expect(out.priceDKK).toBe(139900);
  expect(out.sold).toBeNull();
  expect(out.location).toBe("6700 Esbjerg");
  expect(out.attributes.map((a: any) => a.name)).toEqual(["Modelår"]);
});

test("the Product's price wins over the page's text; a dealer's '(ekskl. moms)' still reads as kroner", async () => {
  const product = { "@type": "Product", offers: { price: "55000", availability: "https://schema.org/InStock" } };
  expect((await show("https://www.dba.dk/mobility/item/1", vehiclePage({ jsonLd: [product], priceText: "1 kr." }))).priceDKK).toBe(55000);
  expect((await show("https://www.dba.dk/mobility/item/1", vehiclePage({ priceText: "55.000 kr. (ekskl. moms)" }))).priceDKK).toBe(55000);
});

test("a vehicle's description loses phone numbers and its registration line", async () => {
  const out = await show("https://www.dba.dk/mobility/item/1", vehiclePage({ description: ["Kontakt Erik på 20000002", "Registreringsnummer: XY12345", "Første registrering: 12.07.2005"] }));
  expect(out.description).toBe("Kontakt Erik på [telefon fjernet]\nFørste registrering: 12.07.2005");
});

test("a marketplace description loses phone numbers too", async () => {
  const page = { title: "Sofa", tradeType: "Til salg", priceText: "500 kr.", jsonLd: null, description: ["RING PÅ TLF 20000003 FOR NÆRMERE AFTALE"], attributes: [], address: null, info: "Sidst redigeret: 28.12.2026 kl. 14:44", images: [], breadcrumbs: [] };
  expect((await show("https://www.dba.dk/recommerce/forsale/item/26848335", page)).description).toBe("RING PÅ TLF [telefon fjernet] FOR NÆRMERE AFTALE");
});

test("a plate in lower case or with hyphens or dots is redacted; amounts after kr, ca or km and words ending in two letters stay", () => {
  const lines = [
    "fri for pant/gæld (zx 40 004)",
    "Plader ZX-40-004 og ZX.40.004 følger med, ab12345 også, Xy 98 765 ligeså",
    "Pris kr 12.500 eller KR 12.500, ca 12 000 km, km 15.900, kr. 9.995, Ca. 25.000",
    "Kørt 15.900 km, sælges for 45.000 kr i 8600 Silkeborg, DK-8600, synet 12.07.2025, årgang 2015-2018",
    "Før 15.000 nu 12.500 kr, PRIS NU 12.500, pris nu 12 500 kr, de 12.500 kr",
    "stel wvwzzz1jzxw000001 tjekket",
  ];
  expect(redactDescription(lines)!.split("\n")).toEqual([
    "fri for pant/gæld ([reg.nr. fjernet])",
    "Plader [reg.nr. fjernet] og [reg.nr. fjernet] følger med, [reg.nr. fjernet] også, [reg.nr. fjernet] ligeså",
    "Pris kr 12.500 eller KR 12.500, ca 12 000 km, km 15.900, kr. 9.995, Ca. 25.000",
    "Kørt 15.900 km, sælges for 45.000 kr i 8600 Silkeborg, DK-8600, synet 12.07.2025, årgang 2015-2018",
    "Før 15.000 nu 12.500 kr, PRIS NU 12.500, pris nu 12 500 kr, de 12.500 kr",
    "stel [stelnummer fjernet] tjekket",
  ]);
});

test("phone numbers in every grouping, e-mails, plates and VINs are redacted; prices, years, dates, mileage and spans with a unit stay", () => {
  const lines = [
    "Kontakt: 30 00 00 04",
    "Kontakt mig på 4000 0005 for aftale om fremvisning.",
    "Mægler: tlf. +45 50 00 00 06",
    "Skriv til sælger@example.dk",
    "Nummerplade AB 12 345 medfølger, stel WVWZZZ1JZXW000001",
    "Pris 139.900 kr, kørt 150.900 km, årgang 2015-2018, synet 12.07.2025, vægt ca. 1200-1400 kg",
    "Ring 2000-0007 efter kl. 16",
    "Reg.nr. oplyses ved henvendelse",
    "Stelnummer: se billede",
    "VIN: oplyses",
    "Plads til vin og vand",
  ];
  expect(redactDescription(lines)!.split("\n")).toEqual([
    "Kontakt: [telefon fjernet]",
    "Kontakt mig på [telefon fjernet] for aftale om fremvisning.",
    "Mægler: tlf. [telefon fjernet]",
    "Skriv til [e-mail fjernet]",
    "Nummerplade [reg.nr. fjernet] medfølger, stel [stelnummer fjernet]",
    "Pris 139.900 kr, kørt 150.900 km, årgang 2015-2018, synet 12.07.2025, vægt ca. 1200-1400 kg",
    "Ring [telefon fjernet] efter kl. 16",
    "Plads til vin og vand",
  ]);
  expect(redactDescription([])).toBeNull();
  expect(redactDescription(null)).toBeNull();
});
