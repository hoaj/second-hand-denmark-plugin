// A Clerk key that no longer works heals in the same run: 401, bootstrap reads the new key off the front page,
// and the command sends its call again with that key. The keys and items here are made up.
import { afterEach, beforeEach, expect, test } from "bun:test";
import site from "../src/site";
import { runTask } from "../src/runtime/task";
import { Client } from "../src/runtime/call";
import { bootstrapStamp, loadSession, saveSession } from "../src/runtime/session";
import categoryList from "../src/commands/category-list";
import listingSearch from "../src/commands/listing-search";
import listingShow from "../src/commands/listing-show";
import { failure, fakeFetch, html, json, makeDeps, tempHome } from "./helpers";

let home: ReturnType<typeof tempHome>;
beforeEach(() => {
  home = tempHome();
  saveSession(home.dir, { headers: {}, ids: { clerkKey: "OLDKEY" }, bootstrapStamp: bootstrapStamp(site) });
});
afterEach(() => home.cleanup());

const product = { id: 1, handle: "sofa-1", name: "Sofa", price: 500, url: "/products/sofa-1", vendor: "Røde Kors Testby (1)", created_at: 1_700_000_000 };
const products = { results: { products: { result: [product], estimated_total_count: 1, facets: { categories: [{ v: "10", c: 1 }] } } } };

/** Clerk takes only `liveKey`; the front page holds `frontKey`. */
function clerk(liveKey: string, frontKey = liveKey) {
  return fakeFetch((r) => {
    const url = new URL(r.url);
    if (url.hostname === "rodekorsgenbrug.dk") return html(`<script>window.theme = { clerk: { key: "${frontKey}" } };</script>`);
    const key = url.pathname === "/v2/search/categories" ? url.searchParams.get("key") : JSON.parse(url.searchParams.get("payload")!).key;
    if (key !== liveKey) return json({ status: "error" }, 401);
    return url.pathname === "/v2/search/categories" ? json({ categories: [{ id: 10, name: "Sofaer", parent: null }] }) : json(products);
  });
}

const sentKeys = (calls: { url: string }[]) =>
  calls.map((c) => {
    const url = new URL(c.url);
    if (url.hostname === "rodekorsgenbrug.dk") return "bootstrap";
    return url.searchParams.get("key") ?? JSON.parse(url.searchParams.get("payload")!).key;
  });

test("listing search: a stale key gives 401, then bootstrap, then success with the new key", async () => {
  const { fetch, calls } = clerk("NEWKEY");
  const out = (await runTask(new Client(site, makeDeps(fetch, home.dir).deps), listingSearch, listingSearch.args.parse({ query: "sofa" }), undefined)).value as { total: number };
  expect(out.total).toBe(1);
  // The runtime's own retry still carries the old key; the command's call with the new key is the one that answers.
  expect(sentKeys(calls)).toEqual(["OLDKEY", "bootstrap", "OLDKEY", "NEWKEY"]);
  expect(loadSession(home.dir)!.ids.clerkKey).toBe("NEWKEY");
});

test("listing show and category list heal the same way", async () => {
  const { fetch } = clerk("NEWKEY");
  const show = (await runTask(new Client(site, makeDeps(fetch, home.dir).deps), listingShow, { id: "1" }, undefined)).value as { title: string };
  expect(show.title).toBe("Sofa");
  saveSession(home.dir, { headers: {}, ids: { clerkKey: "OLDKEY" }, bootstrapStamp: bootstrapStamp(site) });
  const list = (await runTask(new Client(site, makeDeps(fetch, home.dir).deps), categoryList, {}, undefined)).value as { categories: unknown[] };
  expect(list.categories).toEqual([{ id: "10", name: "Sofaer", parentId: null, count: 1 }]);
});

test("a key the front page still holds but Clerk refuses ends as drift auth, sent once more at most", async () => {
  const { fetch, calls } = clerk("NEWKEY", "OLDKEY");
  const f = await failure(runTask(new Client(site, makeDeps(fetch, home.dir).deps), listingSearch, listingSearch.args.parse({ query: "sofa" }), undefined));
  expect(f.kind).toBe("drift");
  expect(sentKeys(calls)).toEqual(["OLDKEY", "bootstrap", "OLDKEY"]);
});
