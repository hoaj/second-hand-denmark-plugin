import { describe, expect, test } from "bun:test";
import { interleave, merge, type Listing } from "../src/search";
import type { SiteName } from "../src/taxonomy";

const l = (id: string, over: Partial<Listing> = {}): Listing => ({
  id,
  url: `https://example.dk/${id}`,
  title: id,
  priceDKK: null,
  location: null,
  publishedAt: null,
  imageUrl: null,
  condition: null,
  sellerType: null,
  shipping: null,
  ...over,
});
const ids = (xs: { site: string; id: string }[]) => xs.map((x) => `${x.site}:${x.id}`);

describe("interleave", () => {
  test("takes each site's listings in turn, in each site's own order", () => {
    const perSite = [
      { site: "dba" as SiteName, listings: [l("a1"), l("a2"), l("a3")] },
      { site: "vinted" as SiteName, listings: [l("b1")] },
      { site: "sellpy" as SiteName, listings: [l("c1"), l("c2")] },
    ];
    expect(ids(interleave(perSite))).toEqual(["dba:a1", "vinted:b1", "sellpy:c1", "dba:a2", "sellpy:c2", "dba:a3"]);
  });

  test("no sites, no listings", () => {
    expect(interleave([])).toEqual([]);
    expect(interleave([{ site: "dba", listings: [] }])).toEqual([]);
  });
});

describe("merge", () => {
  const perSite = [
    {
      site: "dba" as SiteName,
      listings: [l("d1", { priceDKK: 500, publishedAt: "2026-12-29T10:00:00Z" }), l("d2", { priceDKK: null, publishedAt: "2026-12-30T08:00:00+01:00" })],
    },
    { site: "vinted" as SiteName, listings: [l("v1", { priceDKK: 100 }), l("v2", { priceDKK: 900 })] },
    { site: "guloggratis" as SiteName, listings: [l("g1", { priceDKK: 100, publishedAt: "2026-12-30T09:00:00Z" })] },
  ];

  test("relevance is the round-robin order", () => {
    expect(ids(merge(perSite, "relevance"))).toEqual(["dba:d1", "vinted:v1", "guloggratis:g1", "dba:d2", "vinted:v2"]);
  });

  test("newest: by publishedAt, latest first, listings without a date last in relevance order", () => {
    expect(ids(merge(perSite, "newest"))).toEqual(["guloggratis:g1", "dba:d2", "dba:d1", "vinted:v1", "vinted:v2"]);
  });

  test("price-asc: cheapest first, ties in relevance order, no price last", () => {
    expect(ids(merge(perSite, "price-asc"))).toEqual(["vinted:v1", "guloggratis:g1", "dba:d1", "vinted:v2", "dba:d2"]);
  });

  test("price-desc: dearest first, no price still last", () => {
    expect(ids(merge(perSite, "price-desc"))).toEqual(["vinted:v2", "dba:d1", "vinted:v1", "guloggratis:g1", "dba:d2"]);
  });

  test("a date that does not parse counts as none", () => {
    const out = merge([{ site: "dba", listings: [l("x", { publishedAt: "i går" }), l("y", { publishedAt: "2026-01-01T00:00:00Z" })] }], "newest");
    expect(ids(out)).toEqual(["dba:y", "dba:x"]);
  });

  test("every listing carries its site", () => {
    expect(merge(perSite, "relevance").every((x) => typeof x.site === "string")).toBe(true);
  });
});
