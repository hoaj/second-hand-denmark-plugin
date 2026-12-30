// listing search's own rules: sellers in Denmark only, private sellers by default. A fake call stands in for Vinted.
import { expect, test } from "bun:test";
import listingSearch, { itemPause } from "../src/commands/listing-search";
import { Failure } from "../src/runtime/envelope";

type Item = { id: number; amount: string; business: boolean; currency: string; promoted?: boolean; gone?: boolean };

// dk: priced in kroner by a Danish seller; se: a Swedish listing converted to kroner; round: a foreign one that happens
// to convert to whole kroner; pro: a Danish business; oere: a Danish listing priced with øre; gone: sold since the search.
const ITEMS: Item[] = [
  { id: 1, amount: "100.00", business: false, currency: "DKK" },
  { id: 2, amount: "67.41", business: false, currency: "SEK" },
  { id: 3, amount: "149.00", business: false, currency: "PLN" },
  { id: 4, amount: "250.00", business: true, currency: "DKK" },
  { id: 5, amount: "49.95", business: false, currency: "DKK" },
  { id: 6, amount: "80.00", business: false, currency: "DKK", gone: true },
  { id: 7, amount: "90.00", business: false, currency: "DKK", promoted: true },
];

// No real waiting: each pause between item pages is logged among the pages opened.
const realPause = itemPause.wait;
let events: string[] = [];
itemPause.wait = async () => void events.push("pause");

// refuseFrom: the item page from which on Vinted answers 429 (the runtime's network failure after its retries).
function run(args: Record<string, unknown>, refuseFrom?: string) {
  const opened: string[] = [];
  events = [];
  const notes: string[] = [];
  let refusing = false;
  const searched: any[] = [];
  const call = async (op: { name: string }, vars: any) => {
    if (op.name === "GET /svc-catalogue/items") {
      searched.push(vars);
      return {
        items: ITEMS.map((i) => ({
          id: i.id,
          title: `item ${i.id}`,
          url: `/items/${i.id}-x`,
          price: { amount: i.amount, currency_code: "DKK" },
          item_box: null,
          photo: null,
          promoted: i.promoted ?? false,
          user: { business: i.business },
        })),
        pagination: { current_page: 1, total_entries: 500, total_pages: 42 },
      };
    }
    if (op.name === "GET /items/:id") {
      opened.push(vars.id);
      events.push(`open ${vars.id}`);
      if (vars.id === refuseFrom) refusing = true;
      if (refusing) throw new Failure("network", "https://www.vinted.dk isn't responding (HTTP 429).");
      const item = ITEMS.find((i) => String(i.id) === vars.id)!;
      if (item.gone) throw new Failure("drift", "gone", { fingerprint: "GET /items/:id:http::404" });
      return { ld: { name: "x", offers: { priceCurrency: item.currency } }, price: null, url: null, images: [], crumbs: [], attributes: [] };
    }
    throw new Error(`unexpected ${op.name}`);
  };
  const result = listingSearch.run(listingSearch.args.parse(args), { call, session: { ids: {} }, note: (m: string) => notes.push(m) } as any) as Promise<any>;
  return { opened, searched, notes, result, events: () => events };
}

test("only Danish private sellers by default; whole-kroner prices are the only ones opened", async () => {
  const { opened, result } = run({ query: "jakke" });
  const r = await result;
  expect(r.listings.map((l: any) => l.id)).toEqual(["1"]);
  expect(r.listings[0].sellerType).toBe("private");
  // 2 and 5 are not whole kroner, 4 is a business, 7 is paid for: none of them costs an item page.
  expect(opened.sort()).toEqual(["1", "3", "6"]);
  expect(r.total).toBeNull();
  expect(r.hasMore).toBe(true);
});

test("--seller business keeps only Danish businesses, --seller all both", async () => {
  expect((await run({ query: "jakke", seller: "business" }).result).listings.map((l: any) => [l.id, l.sellerType])).toEqual([["4", "business"]]);
  expect((await run({ query: "jakke", seller: "all" }).result).listings.map((l: any) => l.id)).toEqual(["1", "4"]);
});

test("a search page never opens more item pages than Vinted answers in a burst (about 15)", async () => {
  const { searched, result } = run({ query: "x" });
  await result;
  expect(Number(searched[0].per_page)).toBeLessThanOrEqual(12);
  expect(listingSearch.args.parse({ query: "x" }).page).toBe(1);
  expect(listingSearch.args.safeParse({ query: "x", page: 80 }).success).toBe(true);
  expect(listingSearch.args.safeParse({ query: "x", page: 81 }).success).toBe(false);
  expect(listingSearch.args.safeParse({ query: "x", seller: "dealer" }).success).toBe(false);
});

test("a 429 on an item page keeps the listings already checked, opens no more pages and says how many were left", async () => {
  // Vinted refuses from listing 6 on: 1 and 4 were checked as Danish before.
  const { opened, notes, result } = run({ query: "jakke", seller: "all" }, "6");
  const r = await result;
  expect(r.listings.map((l: any) => l.id)).toEqual(["1", "4"]);
  expect(r.hasMore).toBe(true);
  // One at a time, in the search's order, and nothing after the refusal.
  expect(opened).toEqual(["1", "3", "4", "6"]);
  expect(notes.join("\n")).toMatch(/1 of 4 .*not checked.*wait about a minute/i);
});

test("a 429 before any listing is checked as Danish is a network failure, not an empty page", async () => {
  const { opened, result } = run({ query: "jakke" }, "1");
  await expect(result).rejects.toMatchObject({ kind: "network", message: expect.stringMatching(/429.*wait about a minute/i) });
  expect(opened).toEqual(["1"]);
});

test("item pages are opened 1 to 2 s apart, none before the first, and none waited for after a 429", async () => {
  const { events, result } = run({ query: "jakke", seller: "all" }, "6");
  await result;
  expect(events()).toEqual(["open 1", "pause", "open 3", "pause", "open 4", "pause", "open 6"]);
  const start = performance.now();
  await realPause();
  const took = performance.now() - start;
  expect(took).toBeGreaterThanOrEqual(990);
  expect(took).toBeLessThan(2100);
});
