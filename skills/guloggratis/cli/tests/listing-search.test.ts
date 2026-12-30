// listing search's own rules, with a fake call that records what it would send.
import { expect, test } from "bun:test";
import listingSearch from "../src/commands/listing-search";
import { Failure } from "../src/runtime/envelope";

const AREAS = { countries: [{ country: { value: "danmark", title: "Danmark", count: 9 }, regions: [{ region: { value: "fyn", title: "Fyn", count: 9 }, cities: [{ value: "odense", title: "Odense", count: 9 }] }] }] };

function run(args: Record<string, unknown>, hasNext = true) {
  const sent: { op: string; vars: any }[] = [];
  const call = async (op: { name: string }, vars: any) => {
    sent.push({ op: op.name, vars });
    if (op.name === "FilterLocationByAreaListItem") return { data: { filterAreasGrouped: AREAS } };
    return { data: { search: { category: null, listings: [], pagination: { total: 9000, hasNext } } } };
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
