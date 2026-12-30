// Genbyg's category lists: paging past what the site serves, and guide pages without a product list.
import { describe, expect, test } from "bun:test";
import { extractHtml } from "../src/runtime/html";
import { Failure } from "../src/runtime/envelope";
import { driftFingerprint } from "../src/runtime/fingerprint";
import loadCategory2 from "../src/operations/loadCategory2";
import listingSearch from "../src/commands/listing-search";

// POST /indretning/knager/load?page=5 as the site answered it (2026-12-30): the JSON says total 62 and 6 pages,
// but pages 5 and 6 hold only the loader.
const LOADER_ONLY = {
  data: '\n<div class="loader js-loader">\n\t<div class="loader__content">\n\t\t<div class="loader__icon"></div>\n\t\t\t\t\tVent venligst\t\t\t</div>\n</div>\n',
  page: 5,
  per_page: 12,
  total: 62,
  total_pages: 6,
};

const cardHtml = (n: number) =>
  `<div class="grid__item product-list__item" data-product-url="/indretning/knager/${n}/knage"><h2 class="product-list__item__name">Knage ${n}</h2><span class="product-list__item__id">Varenr. ${n}</span><span class="product-list__item__price__current">Nu: 50,00</span></div>`;

describe("load answer", () => {
  test("a loader-only page is no cards, not Drift", () => {
    const html = <string>loadCategory2.html!.from!(LOADER_ONLY);
    const got = extractHtml(html, loadCategory2.html!.fields);
    expect(got.ok).toBe(true);
    expect(loadCategory2.response.parse((got as { value: unknown }).value)).toEqual({ total: "62", totalPages: "6", items: [] });
  });

  test("a page with cards still reads them", () => {
    const html = <string>loadCategory2.html!.from!({ ...LOADER_ONLY, page: 4, data: `<div class="product-list">${cardHtml(1)}${cardHtml(2)}</div>${LOADER_ONLY.data}` });
    const got = extractHtml(html, loadCategory2.html!.fields) as { ok: true; value: { items: unknown[] } };
    expect(got.value.items).toHaveLength(2);
  });
});

const HOME = { top: [{ href: "/indretning/", name: "Indretning" }, { href: "/doere-vinduer/", name: "Døre" }] };
const MENU: Record<string, { links: { href: string; name: string; count: string | null }[] }> = {
  indretning: { links: [{ href: "/indretning/knager/", name: "Knager", count: null }] },
  "doere-vinduer": {
    links: [
      { href: "/doere-vinduer/brugte-doere/", name: "Brugte døre", count: null },
      { href: "/doere-vinduer/brugte-doere/dobbeltdoere/", name: "Dobbeltdøre", count: null },
      { href: "/doere-vinduer/brugte-doere/vaerksted-ydelser/", name: "Værksted - ydelser", count: null },
    ],
  },
};
const card = (n: number) => ({ url: `/indretning/knager/${n}/knage`, title: `Knage ${n}`, varenr: `Varenr. ${n}`, price: "Nu: 50,00", image: null });
const notFound = (op: string) => new Failure("drift", `${op}: the site no longer serves this request (HTTP 404).`, {
  fingerprint: driftFingerprint({ plugin: "second-hand-denmark", skill: "genbyg" }, op, "http", "", "404"),
});

/** Runs listing search with a fake call: `load` answers the category's load Contracts. */
function search(args: Record<string, unknown>, load: (name: string, vars: Record<string, string>) => unknown) {
  const call = async (op: { name: string }, vars: Record<string, string>) => {
    if (op.name === "GET /") return HOME;
    if (op.name === "GET /:c1/") return MENU[vars.c1!];
    return load(op.name, vars);
  };
  const parsed = listingSearch.args.parse(args);
  return listingSearch.run(parsed, { call: call as never, session: { ids: {} }, note: () => {} }) as Promise<{ total: number | null; hasMore: boolean; listings: unknown[] }>;
}

describe("listing search --category", () => {
  test("a short last page has no more, though total_pages says so", async () => {
    const r = await search({ category: "indretning/knager", page: 4 }, () => ({ total: "62", totalPages: "6", items: [card(1), card(2), card(3)] }));
    expect(r).toMatchObject({ total: null, hasMore: false });
    expect(r.listings).toHaveLength(3);
  });

  test("a full page before total_pages has more", async () => {
    const r = await search({ category: "indretning/knager", page: 1 }, () => ({ total: "62", totalPages: "6", items: Array.from({ length: 12 }, (_, i) => card(i + 1)) }));
    expect(r).toMatchObject({ total: null, hasMore: true });
  });

  test("past the last page: an empty list", async () => {
    const r = await search({ category: "indretning/knager", page: 5 }, () => ({ total: "62", totalPages: "6", items: [] }));
    expect(r).toMatchObject({ hasMore: false, listings: [] });
  });

  test("a guide page's 404 is input when a product category still loads", async () => {
    const e = await search({ category: "doere-vinduer/brugte-doere/vaerksted-ydelser" }, (name, vars) => {
      if (vars.c3 === "vaerksted-ydelser") throw notFound(name);
      return { total: "1", totalPages: "1", items: [card(1)] };
    }).catch((e) => e);
    expect(e).toBeInstanceOf(Failure);
    expect(e.kind).toBe("input");
    expect(e.message).toContain("guide page");
  });

  test("a 404 for every category is still Drift", async () => {
    const e = await search({ category: "doere-vinduer/brugte-doere/vaerksted-ydelser" }, (name) => {
      throw notFound(name);
    }).catch((e) => e);
    expect(e).toBeInstanceOf(Failure);
    expect(e.kind).toBe("drift");
  });
});
