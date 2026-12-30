import { describe, expect, test } from "bun:test";
import { run } from "../src/main";
import type { Run, RunResult } from "../src/runner";
import { parseSites, planSite, search, type SearchOptions } from "../src/search";
import { bilbasenRegion, dbaRegion, findPlace } from "../src/sites";
import { SITES, siteCategory } from "../src/taxonomy";

const listing = (id: string) => ({
  id,
  url: `https://example.dk/${id}`,
  title: `item ${id}`,
  priceDKK: 100,
  location: null,
  publishedAt: null,
  imageUrl: null,
  condition: null,
  sellerType: "private",
  shipping: null,
  endsAt: "2027-01-01T00:00:00Z",
});
const ok = (site: string, ids: string[], total: number | null = ids.length): RunResult => ({
  code: 0,
  stdout: JSON.stringify({ site, total, page: 1, hasMore: false, listings: ids.map(listing) }),
  stderr: "· listing search: GET /x\n",
  timedOut: false,
});

/** A fake site runner: answers by site, and records the argv each site got. */
function fake(answers: Partial<Record<string, RunResult | "throw">>) {
  const calls: Record<string, string[]> = {};
  const runner: Run = async (skill, args) => {
    calls[skill] = args;
    const a = answers[skill];
    if (a === "throw") throw new Error("skill dab is not in /nowhere");
    return a ?? ok(skill, [`${skill}-1`]);
  };
  return { runner, calls };
}
const base: SearchOptions = { category: "moebler", sort: "relevance", sites: [...SITES], page: 1 };

describe("planSite", () => {
  test("passes the site's own category id, the shared flags and --seller private", () => {
    expect(planSite("dba", { ...base, category: "cykler", query: "racer", maxPrice: 2000, sort: "newest" })).toEqual({
      args: ["listing", "search", "--category", "1.69.3963", "--query", "racer", "--max-price", "2000", "--sort", "newest", "--page", "1", "--seller", "private"],
      notes: [],
    });
  });

  test("--seller private goes to every mixed marketplace that takes it, and to no dealer", () => {
    const withSeller = SITES.filter((site) => {
      const plan = planSite(site, { ...base, category: "moebler", query: "x" });
      return "args" in plan && plan.args.includes("--seller");
    });
    expect(withSeller).toEqual(["dba", "guloggratis"]);
    for (const site of ["vinted", "bilbasen"] as const) {
      const key = site === "vinted" ? "toej-dame" : "biler";
      expect(planSite(site, { ...base, category: key })).toMatchObject({ args: expect.arrayContaining(["--seller", "private"]) });
    }
    const fb = planSite("facebook-marketplace", { ...base, query: "sofa" });
    expect(fb).toMatchObject({ notes: expect.arrayContaining([expect.stringContaining("cannot tell private sellers from businesses")]) });
    expect("args" in fb && fb.args.includes("--seller")).toBe(false);
  });

  test("skips a site that has no category for the key", () => {
    expect(planSite("genbyg", { ...base, category: "cykler" })).toEqual({ skip: "category not on this site" });
    expect(planSite("bilbasen", { ...base, category: "moebler" })).toEqual({ skip: "category not on this site" });
    expect(planSite("vinted", { ...base, category: "biler" })).toEqual({ skip: "category not on this site" });
  });

  test("vehicle keys reach DBA's mobility types, Bilbasen and Gul og Gratis", () => {
    const cat = (site: (typeof SITES)[number], category: string) => {
      const plan = planSite(site, { ...base, category });
      return "args" in plan ? plan.args[plan.args.indexOf("--category") + 1] : plan.skip;
    };
    expect(cat("dba", "biler")).toBe("mobility:car");
    expect(cat("dba", "varebiler")).toBe("mobility:van");
    expect(cat("bilbasen", "biler")).toBe("Car");
    expect(cat("guloggratis", "biler")).toBe("biler-og-koeretoejer/personbiler");
    expect(cat("dba", "baade")).toBe("mobility:boat");
    expect(cat("dba", "atv")).toBe("mobility:atv");
    expect(cat("guloggratis", "atv")).toBe("biler-og-koeretoejer/crosser-atv-og-gokart");
    expect(cat("bilbasen", "autocampere")).toBe("Autocamper");
    expect(cat("facebook-marketplace", "biler")).toBe("category not on this site");
  });

  test("a whole-site mapping sends no --category; Genbyg and Børneloppen need --query for it, Klaravik does not", () => {
    expect(planSite("genbyg", { ...base, category: "byggematerialer", query: "mursten" })).toEqual({
      args: ["listing", "search", "--query", "mursten", "--sort", "relevance", "--page", "1"],
      notes: [],
    });
    expect("skip" in planSite("genbyg", { ...base, category: "byggematerialer" })).toBe(true);
    expect("skip" in planSite("boerneloppen", { ...base, category: "boern" })).toBe(true);
    expect(planSite("klaravik", { ...base, category: "maskiner" })).toEqual({ args: ["listing", "search", "--sort", "relevance", "--page", "1"], notes: [] });
  });

  test("--location goes to Facebook unchanged, DBA and Gul og Gratis as its region, and is noted elsewhere", () => {
    const o = { ...base, query: "sofa", location: findPlace("viborg")! };
    expect(planSite("facebook-marketplace", o)).toMatchObject({ args: expect.arrayContaining(["--location", "viborg"]) });
    expect(planSite("dba", o)).toMatchObject({ args: expect.arrayContaining(["--region", "0.200007"]) });
    expect(planSite("guloggratis", o)).toMatchObject({ args: expect.arrayContaining(["--region", "vestogmidtjylland,nordvestjylland"]) });
    expect(planSite("bilbasen", { ...o, category: "biler" })).toMatchObject({ args: expect.arrayContaining(["--region", "østjylland"]) });
    expect(planSite("rodekors-genbrug", o)).toMatchObject({ notes: ["--location not applied: this site has no location filter"] });
  });

  test("Facebook is skipped for a place it cannot search from, and says when it searches around København", () => {
    expect(planSite("facebook-marketplace", { ...base, location: findPlace("Anholt")! })).toEqual({ skip: "Facebook has no city page near Anholt to search from" });
    expect(planSite("facebook-marketplace", base)).toMatchObject({ notes: expect.arrayContaining([expect.stringContaining("centred on København")]) });
  });

  test("Facebook pages on", () => {
    expect(planSite("facebook-marketplace", { ...base, page: 2 })).toMatchObject({ args: expect.arrayContaining(["--page", "2"]) });
  });
});

describe("--location", () => {
  test("any Danish town, village or postcode, in any spelling", () => {
    expect(findPlace("Sønderborg")).toMatchObject({ name: "Sønderborg", dba: "0.200008", guloggratis: "sydjylland,soenderjylland,vestogmidtjylland", postcode: 6400 });
    expect(findPlace("soenderborg")?.name).toBe("Sønderborg");
    expect(findPlace("2100")).toMatchObject({ dba: "0.200001", postcode: 2100 });
    expect(findPlace("Rønne")).toMatchObject({ dba: "0.200010", guloggratis: "bornholm", bilbasen: "bornholm" });
    expect(findPlace("Nakskov")).toMatchObject({ dba: "0.200004", bilbasen: "lolland-falster" });
    expect(findPlace("Næstved")).toMatchObject({ dba: "0.200004", bilbasen: "syd-vestsjælland" });
    expect(findPlace("Malmö")).toBe(null);
  });

  test("a place without a postcode takes the nearest place's", () => {
    const kbh = findPlace("København")!;
    expect(kbh).toMatchObject({ dba: "0.200001", bilbasen: "københavn" });
    expect(kbh.postcode).toBeGreaterThanOrEqual(1000);
    expect(kbh.postcode).toBeLessThan(2500);
    expect(findPlace("Aarhus")).toMatchObject({ dba: "0.200006", guloggratis: "oestjylland,vestogmidtjylland,sydjylland" });
  });

  test("a DBA region gets every Gul og Gratis area that files its towns", () => {
    const areas = (place: string) => findPlace(place)!.guloggratis.split(",");
    expect(areas("Silkeborg")).toEqual(expect.arrayContaining(["oestjylland", "vestogmidtjylland"]));
    expect(areas("Kjellerup")).toContain("vestogmidtjylland");
    expect(areas("Hedensted")).toContain("sydjylland");
    for (const town of ["Greve", "Hedehusene", "Solrød Strand", "Karlslunde"]) expect(areas(town)).toEqual(expect.arrayContaining(["koebnhavnogomegn", "midtogoetsjaelland"]));
    expect(areas("Værløse")).toContain("nordsjaelland");
    expect(areas("Hørsholm")).toContain("koebnhavnogomegn");
    expect(areas("Herlufmagle")).toContain("sydsjaellandlollandfalstermoen");
    expect(areas("Tarm")).toContain("vestogmidtjylland");
  });

  test("Bilbasen's region runs, where they differ from DBA's", () => {
    // Viborg, Thisted, Hurup Thy, Mors, Hobro, Mariager, Aalestrup, Hørsholm, Greve, Værløse, Nørre Nebel, Oksbøl, Give
    expect([8800, 7700, 7760, 7900, 9500, 9550, 9620, 2970, 2670, 3500, 6830, 6840, 7323].map(bilbasenRegion)).toEqual([
      "østjylland", "nordjylland", "vestjylland", "nordjylland", "østjylland", "østjylland", "østjylland", "københavn", "syd-vestsjælland", "nordsjælland", "vestjylland", "syd-sønderjylland", "vestjylland",
    ]);
    expect([8800, 7700, 9500, 2970, 2670, 3500].map(dbaRegion)).toEqual(["0.200007", "0.200007", "0.200005", "0.200002", "0.200001", "0.200001"]);
  });

  test("DBA's region runs", () => {
    expect([1050, 2930, 2942, 3500, 3700, 4000, 4245, 4600, 5000, 6000, 6900, 7100, 7400, 8000, 8800, 9000].map(dbaRegion)).toEqual([
      "0.200001", "0.200001", "0.200002", "0.200001", "0.200010", "0.200003", "0.200004", "0.200004", "0.200009", "0.200008", "0.200007", "0.200008", "0.200007", "0.200006", "0.200007", "0.200005",
    ]);
  });
});

describe("search", () => {
  test("one site failing, timing out or crashing never fails the search", async () => {
    const { runner } = fake({
      vinted: { code: 5, stdout: JSON.stringify({ error: { kind: "network", message: "vinted.dk did not answer" } }), stderr: "", timedOut: false },
      sellpy: { code: null, stdout: "", stderr: "", timedOut: true },
      "rodekors-genbrug": { code: 1, stdout: "", stderr: "Segmentation fault\n", timedOut: false },
      dab: "throw",
      genbyg: { code: 0, stdout: "not json", stderr: "", timedOut: false },
    });
    const out = await search(runner, { ...base, category: "belysning", query: "lampe" }, 90_000);
    const by = Object.fromEntries(out.sites.map((s) => [s.site, s]));
    expect(by.vinted).toEqual({ site: "vinted", status: "failed", reason: "network: vinted.dk did not answer", total: null, count: 0, exitCode: 5 });
    expect(by.sellpy).toMatchObject({ status: "failed", reason: "timed out after 90 s", exitCode: null });
    expect(by["rodekors-genbrug"]).toMatchObject({ status: "failed", reason: "Segmentation fault", exitCode: 1 });
    expect(by.dab).toMatchObject({ status: "failed", reason: "skill dab is not in /nowhere", exitCode: null });
    expect(by.genbyg).toMatchObject({ status: "failed", reason: "unexpected output", exitCode: 0 });
    expect(by.dba).toEqual({ site: "dba", status: "ok", reason: null, total: 1, count: 1, exitCode: 0 });
    expect(out.listings.map((l) => l.site)).toEqual(["dba", "guloggratis", "facebook-marketplace"]);
  });

  test("listings keep the shared fields only, with their site", async () => {
    const { runner } = fake({});
    const out = await search(runner, { ...base, query: "lampe", sites: ["dba"] });
    expect(out.sites[0]!.reason).toBe(null);
    const { endsAt: _, ...shared } = listing("dba-1");
    expect(out.listings[0]).toStrictEqual({ site: "dba", ...shared } as never);
  });

  test("a listing that breaks the shared shape fails its site, not the search", async () => {
    const bad = { code: 0, stdout: JSON.stringify({ total: 1, listings: [{ id: 1 }] }), stderr: "", timedOut: false };
    const out = await search(fake({ dba: bad }).runner, { ...base, category: "boeger", query: "x", sites: ["dba", "vinted"] });
    expect(out.sites[0]).toMatchObject({ site: "dba", status: "failed" });
    expect(out.sites[0]!.reason).toStartWith("unexpected output (listings.0.id");
    expect(out.sites[1]).toMatchObject({ site: "vinted", status: "ok", count: 1 });
  });

  test("a business listing from a mixed marketplace is dropped; a dealer site keeps its own", async () => {
    const mixed = (site: string): RunResult => ({
      code: 0,
      stdout: JSON.stringify({ site, total: 2, listings: [listing(`${site}-p`), { ...listing(`${site}-b`), sellerType: "business" }] }),
      stderr: "",
      timedOut: false,
    });
    const { runner } = fake({ dba: mixed("dba"), sellpy: mixed("sellpy") });
    const out = await search(runner, { ...base, sites: ["dba", "sellpy"] });
    expect(out.listings.map((l) => l.id)).toEqual(["dba-p", "sellpy-p", "sellpy-b"]);
    expect(out.sites.map((s) => [s.site, s.total, s.count])).toEqual([["dba", 2, 1], ["sellpy", 2, 2]]);
  });

  test("Facebook's note (a sign-in wall part way) is passed on in its reason", async () => {
    const fb: RunResult = { code: 0, stdout: JSON.stringify({ total: null, listings: [listing("1")], note: "stopped after 2 of 5 loads: sign-in wall" }), stderr: "", timedOut: false };
    const out = await search(fake({ "facebook-marketplace": fb }).runner, { ...base, sites: ["facebook-marketplace"], location: findPlace("Odense")! });
    expect(out.sites[0]!.reason).toBe("Facebook cannot tell private sellers from businesses: some listings may be dealers'; stopped after 2 of 5 loads: sign-in wall");
  });

  test("skipped sites are not run", async () => {
    const { runner, calls } = fake({});
    const out = await search(runner, { ...base, category: "hvidevarer" });
    expect(Object.keys(calls).sort()).toEqual(["dba", "genbyg", "guloggratis"]);
    expect(out.sites.filter((s) => s.status === "skipped").every((s) => s.reason === "category not on this site")).toBe(true);
  });
});

describe("run", () => {
  test("every site failing exits 1 with each reason", async () => {
    const down = { code: 5, stdout: JSON.stringify({ error: { kind: "network", message: "down" } }), stderr: "", timedOut: false };
    const runner: Run = async () => down;
    const out = await run(["search", "--category", "boeger", "--query", "sofa", "--sites", "dba,vinted"], runner);
    expect(out.code).toBe(1);
    expect(out.error?.kind).toBe("failed");
    expect((out.error?.sites as { reason: string }[]).map((s) => s.reason)).toEqual(["network: down", "network: down"]);
  });

  test("input mistakes throw before any site runs", async () => {
    const { runner, calls } = fake({});
    for (const argv of [
      ["search"],
      ["search", "--query", "sofa"],
      ["search", "--category", "nope"],
      ["search", "--category", "moebler", "--sort", "cheapest"],
      ["search", "--category", "moebler", "--sites", "dba,ebay"],
      ["search", "--category", "moebler", "--location", "Malmö"],
      ["search", "--category", "moebler", "--min-price", "500", "--max-price", "100"],
      ["search", "--category", "moebler", "--page", "0"],
      ["search", "--category", "moebler", "--query"],
      ["search", "--color", "red"],
      ["show", "--site", "dba"],
      ["frobnicate"],
    ]) {
      await expect(run(argv, runner)).rejects.toThrow();
    }
    expect(calls).toEqual({});
  });

  test("search without --category names the keys", async () => {
    await expect(run(["search", "--query", "sofa"], fake({}).runner)).rejects.toThrow(/give --category, one of: moebler, cykler/);
  });

  test("show passes the site's JSON, and its exit code on failure", async () => {
    const shown = { site: "dba", id: "1", title: "Sofa" };
    const okRun: Run = async () => ({ code: 0, stdout: JSON.stringify(shown), stderr: "", timedOut: false });
    expect(await run(["show", "--site", "dba", "--id", "1"], okRun)).toEqual({ doc: shown, code: 0 });
    const gone: Run = async () => ({ code: 2, stdout: JSON.stringify({ error: { kind: "input", message: "No listing with that --id" } }), stderr: "", timedOut: false });
    const out = await run(["show", "--site", "dba", "--id", "99999999999"], gone);
    expect(out).toMatchObject({ code: 2, error: { kind: "input", message: "No listing with that --id", site: "dba", exitCode: 2 } });
  });

  test("show passes the site's own error on, so its SKILL.md's failure table applies", async () => {
    const wall = { kind: "network", message: "Facebook showed its sign-in page", blocked: "sign-in-wall", next: "Try again in a few hours" };
    const blocked: Run = async () => ({ code: 5, stdout: JSON.stringify({ error: wall }), stderr: "", timedOut: false });
    expect(await run(["show", "--site", "facebook-marketplace", "--id", "1"], blocked)).toEqual({
      doc: null,
      code: 5,
      error: { ...wall, site: "facebook-marketplace", exitCode: 5 },
    });
    const slow: Run = async () => ({ code: null, stdout: "", stderr: "", timedOut: true });
    expect(await run(["show", "--site", "dba", "--id", "1"], slow)).toMatchObject({
      code: 1,
      error: { kind: "failed", message: "dba: timed out after 90 s", site: "dba", exitCode: null },
    });
  });

  test("categories prints every site for every key", async () => {
    const out = (await run(["categories"])).doc as { categories: { key: string; sites: Record<string, string | null> }[] };
    for (const c of out.categories) expect(Object.keys(c.sites)).toEqual([...SITES]);
  });
});

describe("the user's choices", () => {
  test("vinted runs only when --sites names it", () => {
    expect(parseSites(undefined)).not.toContain("vinted");
    expect(parseSites(undefined)).toContain("dba");
    expect(parseSites("vinted,dba")).toEqual(["vinted", "dba"]);
  });

  test("vehicle keys hold no company auctions from dab or Klaravik", () => {
    for (const key of ["biler", "varebiler", "mc", "knallerter", "atv", "baade", "campingvogne", "autocampere"]) {
      expect(siteCategory(key, "dab")).toBeNull();
      expect(siteCategory(key, "klaravik")).toBeNull();
    }
  });
});
