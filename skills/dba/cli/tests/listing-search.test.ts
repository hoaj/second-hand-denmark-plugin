// listing search's own rules (Denmark only, private sellers by default, vehicles), with a fake call that records what
// it would send.
import { expect, test } from "bun:test";
import listingSearch from "../src/commands/listing-search";
import { Failure } from "../src/runtime/envelope";

const REGIONS = [
  { name: "location", value: "0.200001", display_name: "København og omegn", hits: 9 },
  { name: "location", value: "0.200011", display_name: "Færøerne", hits: 1 },
];

function run(args: Record<string, unknown>, docs: { marketplace?: object[]; vehicles?: object[] } = {}) {
  const sent: { op: string; vars: any }[] = [];
  const call = async (op: { name: string }, vars: any) => {
    sent.push({ op: op.name, vars });
    const metadata = { result_size: { match_count: 9 }, paging: { current: 1, last: 1 } };
    if (op.name.startsWith("GET /mobility/")) {
      const filters = [
        { name: "location", filter_items: REGIONS },
        { name: "make", filter_items: [{ name: "make", value: "1487", display_name: "Honda", hits: 3 }] },
        { name: "engine_fuel", filter_items: [{ name: "engine_fuel", value: "1", display_name: "Benzin", hits: 3 }] },
        { name: "year", filter_items: [] },
      ];
      return { docs: docs.vehicles ?? [], filters, metadata };
    }
    return { docs: docs.marketplace ?? [], filters: [{ name: "location", filter_items: REGIONS }, { name: "category", filter_items: [] }], metadata };
  };
  const result = listingSearch.run(listingSearch.args.parse(args), { call, session: { ids: {} }, note() {} } as any);
  return { sent, result };
}

const vehicle = (id: string, dealer_segment: string) => ({ id, heading: id, canonical_url: `https://www.dba.dk/mobility/item/${id}`, dealer_segment, year: 0, make: "Honda" });
const item = (id: string, flags: string[]) => ({ id, heading: id, canonical_url: `https://www.dba.dk/recommerce/forsale/item/${id}`, flags });
const fails = async (p: Promise<unknown>) => (await p.catch((e: unknown) => e)) as Failure;

test("the marketplace asks for private sellers in DBA's twelve Danish regions by default", async () => {
  const { sent, result } = run({ query: "sofa" });
  await result;
  expect(sent[0]!.vars.dealer_segment).toBe("1");
  expect(sent[0]!.vars.location).toHaveLength(12);
  expect(sent[0]!.vars.location).toContain("0.200011"); // Færøerne
  expect(sent[0]!.vars.location).toContain("0.200012"); // Grønland
});

test("--seller all sends no seller filter; --region replaces the twelve regions", async () => {
  const { sent, result } = run({ query: "sofa", seller: "all", region: "0.200011" });
  await result;
  expect(sent[0]!.vars.dealer_segment).toBeUndefined();
  expect(sent[0]!.vars.location).toEqual(["0.200011"]);
});

test("a listing the seller filter let through that is not private, or does not say, is left out", async () => {
  const { result } = run({ query: "sofa" }, { marketplace: [item("a", ["private"]), item("b", ["retailer"]), item("c", [])] });
  expect(((await result) as any).listings.map((l: any) => l.id)).toEqual(["a"]);
});

test("a boat search asks for private sellers, Danish regions and boats lying in Denmark", async () => {
  const { sent, result } = run({ category: "mobility:boat" });
  await result;
  expect(sent[0]!.vars).toMatchObject({ searchKey: "SEARCH_ID_BOAT_USED", dealer_segment: "1", motor_ad_location: "1" });
  expect(sent[0]!.vars.location).toHaveLength(12);
});

test("vans are the car search narrowed to DBA's two van registration classes", async () => {
  const { sent, result } = run({ category: "mobility:van" });
  await result;
  expect(sent[0]!.vars).toMatchObject({ searchKey: "SEARCH_ID_CAR_USED", dealer_segment: "3", registration_class: ["2", "8"] });
  const car = run({ category: "mobility:car" });
  await car.result;
  expect(car.sent[0]!.vars.registration_class).toBeUndefined();
});

test("cars and caravans use their own seller filters", async () => {
  const car = run({ category: "mobility:car", seller: "business" });
  await car.result;
  expect(car.sent[0]!.vars).toMatchObject({ searchKey: "SEARCH_ID_CAR_USED", dealer_segment: "2" });
  const caravan = run({ category: "mobility:caravan" });
  await caravan.result;
  expect(caravan.sent[0]!.vars).toMatchObject({ searchKey: "SEARCH_ID_CAR_CARAVAN", caravan_dealer_segment: "3" });
});

test("--make and --fuel are resolved by name from the type's own filter trees", async () => {
  const { sent, result } = run({ category: "mobility:mc", make: "honda", fuel: "petrol" }, { vehicles: [vehicle("1", "Privat"), vehicle("2", "Forhandler")] });
  const out = (await result) as any;
  expect(sent.at(-1)!.vars).toMatchObject({ make: ["1487"], engine_fuel: ["1"] });
  expect(out.listings.map((l: any) => l.id)).toEqual(["1"]);
  expect(out.listings[0].vehicle).toMatchObject({ make: "Honda", year: null });
});

test("a make DBA does not list, and vehicle flags on the marketplace, are input", async () => {
  expect((await fails(run({ category: "mobility:mc", make: "Narnia" }).result)).kind).toBe("input");
  expect((await fails(run({ query: "sofa", make: "Audi" }).result)).kind).toBe("input");
  expect((await fails(run({ category: "mobility:mc", maxKm: 1000 }).result)).kind).toBe("input"); // the fake MC answer has no mileage filter
  expect((await fails(run({ category: "mobility:narnia" }).result)).kind).toBe("input");
});
