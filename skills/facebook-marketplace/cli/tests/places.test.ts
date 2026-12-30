// Danish places, the Facebook city page a search is centred on, the Denmark-only filter and the price bands.
import { describe, expect, test } from "bun:test";
import { findPlace, isDanishListing, isDanishListingPage, listPlaces, MAX_CENTRE_KM } from "../src/lib/places";
import { priceBands } from "../src/commands/listing-search";

describe("findPlace", () => {
  test("a name in any spelling, a postcode, an alias", () => {
    for (const s of ["Aarhus", "Århus", "aarhus"]) expect(findPlace(s)?.name).toBe("Aarhus");
    for (const s of ["København", "koebenhavn", "kobenhavn", "Copenhagen", "kbh"]) expect(findPlace(s)?.name).toBe("København");
    expect(findPlace("2300")?.name).toBe("København S");
    expect(findPlace("Nykøbing F")?.municipality).toBe("Guldborgsund");
  });

  test("a shared name: the most populous, or the one in the municipality given", () => {
    expect(findPlace("Viby")?.municipality).toBe("Aarhus");
    expect(findPlace("Viby, Roskilde")?.municipality).toBe("Roskilde");
  });

  test("no such place", () => {
    expect(findPlace("Malmö")).toBeUndefined();
    expect(findPlace("9999")).toBeUndefined();
  });

  test("a Danish town is centred on a Facebook city page near it, Bornholm too; Anholt has none", () => {
    expect(findPlace("Sønderborg")!.centre.km).toBeLessThan(2);
    expect(findPlace("Grenaa")!.centre.km).toBeLessThan(2);
    expect(findPlace("Rønne")!.centre).toMatchObject({ id: "103123633061807", name: "Rønne" });
    for (const s of ["Svaneke", "Allinge", "Gudhjem", "Byrum"]) expect(findPlace(s)!.centre.km).toBeLessThan(MAX_CENTRE_KM);
    expect(findPlace("Anholt")!.centre.km).toBeGreaterThan(MAX_CENTRE_KM);
  });

  test("villages, suburbs and short names that turn up as listings' places", () => {
    for (const s of ["Thurø", "Tjørring", "Kliplev", "Vester Sottrup", "Tvis", "Felsted", "Kvissel", "Bovrup", "Alslev", "Hastrup", "Mosede", "Vollerup", "Stubbæk", "Ugilt", "Bjergby", "Kogtved", "Vinding", "Mejdal", "Frankerup"])
      expect(findPlace(s)?.name).toBe(s);
    expect(findPlace("Mejrup Kirkeby")?.name).toBe("Mejrup");
    expect(findPlace("Lyngby")?.name).toBe("Kongens Lyngby");
    expect(findPlace("Lyngby, Norddjurs")?.municipality).toBe("Norddjurs");
    expect(findPlace("Nykøbing S")?.municipality).toBe("Odsherred");
  });

  test("listPlaces filters by name, municipality or postcode", () => {
    expect(listPlaces("rønne").map((l) => l.name)).toContain("Rønne");
    expect(listPlaces("80").every((l) => l.postcodes.some((c) => String(c).startsWith("80")))).toBe(true);
    expect(listPlaces().length).toBeGreaterThan(7000);
  });
});

describe("isDanishListing", () => {
  const g = (city: string, state: string, display: string, id = "1") => ({ city, state, city_page: { id, display_name: display } });

  test("Danish: no state, and a city page ending in Denmark or a Danish place", () => {
    expect(isDanishListing(g("Haderslev", "", "Haderslev, Sonderjylland, Denmark"))).toBe(true);
    expect(isDanishListing(g("Hørsholm", "", "Hørsholm"))).toBe(true);
    expect(isDanishListing(g("København S", "", "København", "109653395718995"))).toBe(true);
    expect(isDanishListing(g("Tórshavn", "", "Tórshavn, Faroe Islands"))).toBe(true);
  });

  test("Danish: a city page named town, municipality or region (Bornholm's)", () => {
    expect(isDanishListing(g("Rønne", "", "Hasle, Bornholm", "107557225941040"))).toBe(true);
    expect(isDanishListing(g("Hasle", "", "Hasle, Bornholm", "999"))).toBe(true);
    expect(isDanishListing(g("Allinge", "", "Allinge, Bornholm, Denmark", "100247670017439"))).toBe(true);
    expect(isDanishListing(g("Gudhjem", "", "Gudhjem, Bornholm"))).toBe(true);
  });

  test("foreign: a state, another country, or nothing that says Denmark", () => {
    expect(isDanishListing(g("Malmö", "M", "Malmö, Sweden"))).toBe(false);
    expect(isDanishListing(g("Svedala", "M", "Svedala"))).toBe(false);
    expect(isDanishListing(g("Lund", "M", "Lund, Sweden"))).toBe(false);
    expect(isDanishListing(g("Wolmirstedt", "ST", "Wolmirstedt"))).toBe(false);
    expect(isDanishListing(g("Flensburg", "", "Flensburg, Germany"))).toBe(false);
    expect(isDanishListing(g("Somewhere", "", "Somewhere"))).toBe(false);
    expect(isDanishListing(null)).toBe(false);
  });

  test("a listing page's place: with a country, or town and municipality", () => {
    expect(isDanishListingPage("Sønderborg, Danmark")).toBe(true);
    expect(isDanishListingPage("Sønderborg, Denmark")).toBe(true);
    for (const t of ["København S, København", "Glamsbjerg, Assens", "Toftlund, Tønder", "Skagen, Frederikshavn", "Rønne, Bornholm"]) expect(isDanishListingPage(t)).toBe(true);
    expect(isDanishListingPage("Malmö, M")).toBe(false);
    expect(isDanishListingPage("Lund, M")).toBe(false);
    expect(isDanishListingPage("Flensburg, Germany")).toBe(false);
    expect(isDanishListingPage(null)).toBe(false);
  });

  test("a listing page's city page: a known Danish one, unless the text names another country", () => {
    expect(isDanishListingPage("Somewhere odd", "103123633061807")).toBe(true);
    expect(isDanishListingPage("København K, København", "copenhagen")).toBe(true);
    expect(isDanishListingPage("Malmö, M", "110837332277562")).toBe(false);
    expect(isDanishListingPage("Malmö, Sweden", "109653395718995")).toBe(false);
  });
});

describe("priceBands", () => {
  test("cut at the prices' quantiles, covering the whole range without overlap", () => {
    const bands = priceBands([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100], 4);
    expect(bands).toEqual([{ min: undefined, max: 299 }, { min: 300, max: 599 }, { min: 600, max: 899 }, { min: 900, max: undefined }]);
  });

  test("inside --min-price and --max-price, repeated prices merged", () => {
    expect(priceBands([500, 500, 500, 500, 2000, 3000, 9000], 4, 100, 5000)).toEqual([{ min: 100, max: 499 }, { min: 500, max: 1999 }, { min: 2000, max: 5000 }]);
  });

  test("prices that give no cuts (all equal, all free, none): log-spaced bands over the range", () => {
    const free = priceBands([0, 0, 0, 0], 4);
    expect(free.length).toBe(4);
    expect(free[0]).toEqual({ min: undefined, max: free[1]!.min! - 1 });
    expect(free[3]!.max).toBeUndefined();
    const same = priceBands(Array(24).fill(500), 6, 500, 3000);
    expect(same.length).toBe(6);
    expect(same[0]!.min).toBe(500);
    expect(same[5]!.max).toBe(3000);
    expect(priceBands([], 4).length).toBe(4);
    expect(priceBands([500, 500], 4, 500, 500)).toEqual([]);
  });

  test("sorted by price: the bands cover the range from the last price the first search showed, that price included", () => {
    const asc = priceBands(Array(24).fill(500), 6, 500, 3000, "price-asc");
    expect(asc[0]!.min).toBe(500);
    expect(asc[asc.length - 1]!.max).toBe(3000);
    expect(asc.length).toBeGreaterThan(1);
    expect(priceBands(Array(24).fill(3000), 6, 500, 3000, "price-asc")).toEqual([{ min: 3000, max: 3000 }]);
    const desc = priceBands([9000, 8000, 7000], 4, undefined, undefined, "price-desc");
    expect(desc[0]!.min).toBeUndefined();
    expect(desc[desc.length - 1]!.max).toBe(7000);
    // 24 free items first: more free ones may follow, so the first band starts at 0 (no minimum).
    const free = priceBands(Array(24).fill(0), 4, undefined, undefined, "price-asc");
    expect(free[0]!.min).toBeUndefined();
    expect(free[0]!.max).toBeGreaterThanOrEqual(0);
  });
});
