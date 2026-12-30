// listing search's own rules, with a fake call that answers like Algolia.
import { expect, test } from "bun:test";
import listingSearch from "../src/commands/listing-search";

const hit = (n: number) => ({ objectID: `id${n}`, metadata: { brand: "IKEA", type: "Sofa" } });

async function hasMore(hits: number, page: number, nbPages: number) {
  const call = async () => ({ results: [{ hits: Array.from({ length: hits }, (_, i) => hit(i)), nbHits: 1500, page: page - 1, nbPages }] });
  const out = (await listingSearch.run(listingSearch.args.parse({ query: "sofa", page }), { call, session: { ids: {} }, note() {} } as any)) as { hasMore: boolean };
  return out.hasMore;
}

test("a short page is the last, though Algolia's estimated nbPages says more", async () => {
  expect(await hasMore(24, 24, 38)).toBe(false);
  expect(await hasMore(0, 25, 38)).toBe(false);
});

test("a full page before nbPages has more; the last of nbPages has none", async () => {
  expect(await hasMore(40, 23, 38)).toBe(true);
  expect(await hasMore(40, 38, 38)).toBe(false);
});
