// listing search's own rules, with a fake call that records what it would send.
import { expect, test } from "bun:test";
import listingSearch from "../src/commands/listing-search";
import { danishZipcode } from "../src/lib/guloggratis";
import { Failure } from "../src/runtime/envelope";

const AREAS = {
  countries: [
    { country: { countryCode: "DK", value: "danmark", title: "Danmark", count: 9 }, regions: [{ region: { value: "fyn", title: "Fyn", count: 9 }, cities: [{ value: "odense", title: "Odense", count: 9 }] }] },
    { country: { countryCode: "DE", value: "tyskland", title: "Tyskland", count: 2 }, regions: [{ region: { value: "slesvig", title: "Slesvig", count: 2 }, cities: [] }] },
    { country: { countryCode: "GL", value: "greenland", title: "Grønland", count: 1 }, regions: [] },
  ],
};

const listing = (id: string) => ({ id, title: id, url: `/annonce/${id}/x`, price: null, listingFields: null, isTransactionEnabled: null, images: null, city: null as string | null, zipcode: null as string | null, createdAt: null, user: { isBusiness: false } });

function run(args: Record<string, unknown>, hasNext = true, found?: ReturnType<typeof listing>[]) {
  const sent: { op: string; vars: any }[] = [];
  const call = async (op: { name: string }, vars: any) => {
    sent.push({ op: op.name, vars });
    if (op.name === "FilterLocationByAreaListItem") return { data: { filterAreasGrouped: AREAS } };
    if (op.name === "GeoLocationSuggestion") return { data: { getLocationSuggestion: [{ latitude: 55.1, longitude: 14.7 }] } };
    // The search abroad finds "abroad"; the search itself finds it and "home" (as when a postcode makes the API ignore the area).
    const abroad = vars.filters.area?.includes("tyskland");
    const listings = abroad ? [listing("abroad")] : (found ?? [listing("abroad"), listing("home")]);
    return { data: { search: { category: null, listings, pagination: { total: 9000, hasNext: abroad ? false : hasNext } } } };
  };
  const result = listingSearch.run(listingSearch.args.parse(args), { call, session: { ids: {} }, note() {} } as any);
  return { sent, result };
}

const search = (sent: { op: string; vars: any }[]) => sent.find((s) => s.op === "SearchPageSearch")!.vars;

test("--max-price 0 alone sends priceFrom 0, or the API ignores it", async () => {
  const { sent, result } = run({ query: "sofa", maxPrice: 0 });
  await result;
  expect(search(sent).filters).toMatchObject({ priceFrom: 0, priceTo: 0 });
});

test("no price flag sends no price", async () => {
  const { sent, result } = run({ query: "sofa" });
  await result;
  expect(search(sent).filters.priceFrom).toBeUndefined();
  expect(search(sent).filters.priceTo).toBeUndefined();
});

test("page 100 is the last one; 101 is refused before any request", async () => {
  expect(((await run({ query: "sofa", page: 100 }).result) as any).hasMore).toBe(false);
  expect(((await run({ query: "sofa", page: 99 }).result) as any).hasMore).toBe(true);
  expect(listingSearch.args.safeParse({ query: "sofa", page: 101 }).success).toBe(false);
});

test("a fractional --distance is refused", () => {
  expect(listingSearch.args.safeParse({ query: "sofa", address: "x", distance: 0.5 }).success).toBe(false);
  expect(listingSearch.args.safeParse({ query: "sofa", address: "x", distance: 5 }).success).toBe(true);
});

test("an unknown --region is input, before the search is sent", async () => {
  const { sent, result } = run({ query: "sofa", region: "fyn,narnia" });
  const err = (await result.catch((e: unknown) => e)) as Failure;
  expect(err).toBeInstanceOf(Failure);
  expect(err.kind).toBe("input");
  expect(err.message).toContain("narnia");
  expect(sent.some((s) => s.op === "SearchPageSearch")).toBe(false);
});

test("known --region ids pass on as the area filter", async () => {
  const { sent, result } = run({ query: "sofa", region: "fyn,odense,danmark" });
  await result;
  expect(search(sent).filters.area).toEqual(["fyn", "odense", "danmark"]);
});

test("listings abroad: the default area is the Danish countries, Grønland included", async () => {
  const { sent, result } = run({ query: "sofa" });
  await result;
  expect(search(sent).filters.area).toEqual(["danmark", "greenland"]);
  expect(sent.filter((s) => s.op === "SearchPageSearch")).toHaveLength(1);
});

test("an area abroad is refused as --region", async () => {
  const err = (await run({ query: "sofa", region: "tyskland" }).result.catch((e: unknown) => e)) as Failure;
  expect(err.kind).toBe("input");
  expect(err.message).toContain("tyskland");
});

test("with a postcode, the search's listings abroad are looked up and dropped, and total is unknown", async () => {
  const { sent, result } = run({ query: "sofa", zipcode: "6330" });
  const out = (await result) as any;
  expect(out.listings.map((l: any) => l.id)).toEqual(["home"]);
  expect(out.total).toBeNull();
  const abroad = sent.filter((s) => s.op === "SearchPageSearch")[1]!.vars.filters;
  expect(abroad).toMatchObject({ term: "sofa", area: ["tyskland"], userType: "Private" });
  expect(abroad.zipcode).toBeUndefined();
});

test("--seller: private by default, business, or all with no seller filter", async () => {
  const seller = async (args: Record<string, unknown>) => {
    const { sent, result } = run({ query: "sofa", ...args });
    await result;
    return search(sent).filters.userType;
  };
  expect(await seller({})).toBe("Private");
  expect(await seller({ seller: "business" })).toBe("Business");
  expect(await seller({ seller: "all" })).toBeUndefined();
});

test("a postcode that can't be Danish is dropped even when the site tags the listing Grønland or Danmark", async () => {
  const at = (id: string, zipcode: string, city: string) => ({ ...listing(id), zipcode, city });
  const found = [at("horst", "25358", "Horst"), at("qaqortoq", "3920", "Qaqortoq"), at("losne", "000003730", "Saint jean de loasne"), at("odense", "5000", "Odense")];
  const out = (await run({ query: "motorcykel jakke" }, true, found).result) as any;
  expect(out.listings.map((l: any) => l.id)).toEqual(["qaqortoq", "odense"]);
  expect(out.total).toBeNull();
  const near = (await run({ query: "sofa", address: "Havnegade 1, 3700 Rønne", distance: 60 }, true, found).result) as any;
  expect(near.listings.map((l: any) => l.id)).toEqual(["qaqortoq", "odense"]);
});

test("Danish, Faroese and Greenlandic postcodes pass; others don't", () => {
  for (const z of ["0800", "1000", "3730", "3920", "9990", "100", "970", null]) expect(danishZipcode(z)).toBe(true);
  for (const z of ["25358", "000003730", "0100", "9991", "99", "1050 K", "N-0150"]) expect(danishZipcode(z)).toBe(false);
});
