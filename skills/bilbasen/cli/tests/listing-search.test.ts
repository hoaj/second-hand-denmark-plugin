// listing search's and listing show's own rules (Denmark only, private sellers by default, values the site would
// silently ignore), with a fake call that records what it would send.
import { expect, test } from "bun:test";
import listingSearch from "../src/commands/listing-search";
import listingShow from "../src/commands/listing-show";
import { Failure } from "../src/runtime/envelope";
import { redactContact, redactDescription } from "../src/lib/redact";

const FILTERS = [
  {
    key: "PopularGroup",
    filterOptions: [
      { key: "Category", optionValues: [{ name: "Personbil", value: "Car" }, { name: "Autocamper", value: "Autocamper" }] },
      { key: "Make", optionValues: [{ name: "VW", value: "VW" }] },
      { key: "Model", dependantOptionValues: [{ parentValue: "VW", optionValues: [{ name: "Golf-Serie", value: "ms-Golf-Serie", optionValues: [{ name: "Golf VII", value: "Golf VII" }] }] }] },
      { key: "PriceRange", optionValues: [{ toValue: 100000 }] }, // a selected range: no name, no value
    ],
  },
  { key: "MoreGroup", filterOptions: [{ key: "SellerDistanceGroup", filterOptions: [{ key: "RegionGroup", filterOptions: [{ key: "Region", optionValues: [{ name: "Fyn", value: "fyn" }] }] }] }] },
];

const listing = (id: number, sellerType: string, region?: string) => ({
  externalId: id,
  uri: `https://www.bilbasen.dk/brugt/bil/vw/golf/x/${id}`,
  media: [],
  price: { price: 50000 },
  make: "VW",
  model: "Golf VII",
  variant: "1,6 TDi",
  location: region ? { zipCode: 5000, city: "Odense C", region } : { zipCode: 2628 },
  sellerType,
});

// `knownZip`: whether the fake site knows the postcode; one it does not know is dropped, so the search covers Denmark.
function run(args: Record<string, unknown>, listings: object[] = [], searched = "Car", knownZip = true) {
  const sent: any[] = [];
  const call = async (_op: unknown, vars: any) => {
    sent.push(vars);
    const hits = vars.pageSize === 1 ? (vars.selectedFilters.ZipCode && knownZip ? 12 : 45000) : listings.length;
    return { listings, filterOptions: FILTERS, searchRequest: { selectedFilters: { Category: { value: { value: searched } } } }, pagination: {}, hits };
  };
  const result = listingSearch.run(listingSearch.args.parse(args), { call, session: { ids: {} }, note() {} } as any);
  return { sent, result };
}

const fails = async (p: Promise<unknown>) => (await p.catch((e: unknown) => e)) as Failure;

test("a search asks for private sellers and cars to buy by default", async () => {
  const { sent, result } = run({});
  await result;
  expect(sent[0].selectedFilters).toEqual({ Category: { value: { value: "Car" } }, Ownership: { value: { value: "Retail" } }, SellerTypes: { values: [{ value: "Private" }] } });
  expect(sent[0].selectedSorting).toBeUndefined();
});

test("--seller all sends no seller filter; business asks for dealers", async () => {
  const all = run({ seller: "all" });
  await all.result;
  expect(all.sent[0].selectedFilters.SellerTypes).toBeUndefined();
  const business = run({ seller: "business" });
  await business.result;
  expect(business.sent[0].selectedFilters.SellerTypes).toEqual({ values: [{ value: "Dealer" }] });
});

test("a category id carries the type, make and model; the model goes under its make", async () => {
  const { sent, result } = run({ category: "Car/VW/Golf VII", sort: "newest", maxKm: "150000", fuel: "diesel" });
  await result;
  expect(sent[0].selectedFilters).toMatchObject({
    Make: { values: [{ value: "VW" }] },
    Model: { values: [{ parent: { key: "Make", value: "VW" }, values: ["Golf VII"] }] },
    Mileage: { value: { toValue: 150000 } },
    FuelType: { values: [{ value: "Diesel" }] },
  });
  expect(sent[0].selectedSorting).toEqual({ sortBy: "date", sortOrder: "desc" });
});

test("a listing Bilbasen places in no Danish region, or whose seller type contradicts the filter, is left out", async () => {
  const { result } = run({}, [listing(1, "Privat", "Fyn"), listing(2, "Privat"), listing(3, "Forhandler", "Fyn"), listing(4, "Ukendt", "Fyn")]);
  const out = (await result) as any;
  expect(out.listings.map((l: any) => l.id)).toEqual(["1"]);
  expect(out.listings[0]).toMatchObject({ location: "Odense C", sellerType: "private", priceDKK: 50000, condition: null, shipping: null });
});

test("values the site would ignore are input failures", async () => {
  expect((await fails(run({ category: "Boat" }, [], "Car").result)).kind).toBe("input"); // falls back to cars on the site
  expect((await fails(run({ make: "vw" }).result)).message).toContain('did you mean "VW"');
  expect((await fails(run({ make: "VW", model: "Golf" }).result)).kind).toBe("input");
  expect((await fails(run({ region: "Fyn" }).result)).message).toContain('did you mean "fyn"');
  expect((await fails(run({ model: "Golf VII" }).result)).kind).toBe("input");
  expect((await fails(run({ zipcode: "5000" }).result)).kind).toBe("input");
});

test("listing show refuses a listing Bilbasen does not place in Denmark", async () => {
  const answer = (place?: string) => ({
    listing: { externalId: 1, canonicalUrl: "https://www.bilbasen.dk/brugt/bil/vw/golf/x/1", vehicle: { make: "VW", model: "Golf", details: [] }, media: { images: [] }, seller: { type: "Private", address: { zipCode: 5000, city: "Odense C" } } },
    tracking: { gtm: { dataLayer: { a: { t: "OFFERED", cdt: 1798626940, prc: { amt: 6740000 } }, ...(place && { l: { l1: { n: place } } }) } } },
  });
  const show = (place?: string) => listingShow.run(listingShow.args.parse({ id: "1" }), { call: async () => answer(place), session: { ids: {} }, note() {} } as any);
  expect(await show("Denmark")).toMatchObject({ location: "5000 Odense C", priceDKK: 67400, sellerType: "private", publishedAt: "2026-12-30T10:35:40.000Z" });
  expect((await fails(show("Germany"))).kind).toBe("input");
  expect((await fails(show())).kind).toBe("input");
});

test("a postcode Bilbasen knows is searched around; one it drops (it would search all of Denmark) is an input failure", async () => {
  const known = run({ zipcode: "1050", distance: "10" });
  await known.result;
  expect(known.sent.at(-1).selectedFilters).toMatchObject({ ZipCode: { value: { numericValue: 1050 } }, DistanceToSeller: { value: { numericValue: 10 } } });
  const unknown = run({ zipcode: "9999", distance: "10" }, [], "Car", false);
  const failure = await fails(unknown.result);
  expect(failure.kind).toBe("input");
  expect(failure.message).toContain("does not know postcode 9999");
  expect(unknown.sent.every((v) => v.pageSize === 1)).toBe(true); // failed before the search itself
});

test("phone numbers and e-mail addresses in a description are removed; prices, km and year spans stay", () => {
  expect(redactContact("Kontakt mig gerne på 12345678")).toBe("Kontakt mig gerne på [telefon fjernet]");
  expect(redactContact("kan vi kontaktes på tlf. 12 34 56 78 eller 8765-4321.")).toBe("kan vi kontaktes på tlf. [telefon fjernet] eller [telefon fjernet].");
  expect(redactContact("Ring +45 2012 3456, 004587654321 eller +4511223344")).toBe("Ring [telefon fjernet], [telefon fjernet] eller [telefon fjernet]");
  expect(redactContact("Skriv til a.b+bil@mail.dk")).toBe("Skriv til [e-mail fjernet]");
  const kept = "Pris 45.000 kr, kørt 123.456 km, serviceret 2015-2018 og den 2026.11.10, garanti til 29.03.2029 eller 10-11-2026";
  expect(redactContact(kept)).toBe(kept);
});

test("a description loses number plates, chassis numbers and the lines that name them; prices, km, years and dates stay", () => {
  const text = [
    "Bilen er fri for pant/gæld (zx 40 004), plader ZX-40-004 eller ZX.40.004 og AB 12 345",
    "Stel WVWZZZ1JZXW000001 er tjekket, også wvwzzz1jzxw000002",
    "Pris 45.000 kr eller kr 44.500, kørt 123.456 km, ved km 112.100 ny motor, serviceret 2015-2018, synet 29.03.2029",
    "Før 50.000 nu 45.000 kr, PRIS NU 45.000, pris nu 44 500 kr",
    "stelnr. 123456789",
    "Registreringsnummer: oplyses ved henvendelse",
    "Reg.nr. CD 67 890",
    "VIN: på billedet",
    "Plads til vin og vand",
  ].join("\n");
  expect(redactDescription(text)).toBe(
    [
      "Bilen er fri for pant/gæld ([reg.nr. fjernet]), plader [reg.nr. fjernet] eller [reg.nr. fjernet] og [reg.nr. fjernet]",
      "Stel [stelnummer fjernet] er tjekket, også [stelnummer fjernet]",
      "Pris 45.000 kr eller kr 44.500, kørt 123.456 km, ved km 112.100 ny motor, serviceret 2015-2018, synet 29.03.2029",
      "Før 50.000 nu 45.000 kr, PRIS NU 45.000, pris nu 44 500 kr",
      "Plads til vin og vand",
    ].join("\n"),
  );
  expect(redactDescription("Reg.nr. AB 12 345")).toBeNull();
});

test("listing show gives the description without the seller's phone number, plate or chassis number", async () => {
  const answer = {
    listing: { externalId: 1, canonicalUrl: "https://www.bilbasen.dk/brugt/bil/vw/golf/x/1", description: " Pæn bil. Ring 12 34 56 78\nFri for gæld (ab 12 345)\nStelnummer: WVWZZZ1JZXW000001 ", vehicle: { make: "VW", model: "Golf", details: [] }, media: { images: [] }, seller: { type: "Private" } },
    tracking: { gtm: { dataLayer: { a: { t: "OFFERED" }, l: { l1: { n: "Denmark" } } } } },
  };
  const out = (await listingShow.run(listingShow.args.parse({ id: "1" }), { call: async () => answer, session: { ids: {} }, note() {} } as any)) as any;
  expect(out.description).toBe("Pæn bil. Ring [telefon fjernet]\nFri for gæld ([reg.nr. fjernet])");
});
