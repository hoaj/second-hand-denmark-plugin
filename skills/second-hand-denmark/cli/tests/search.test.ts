import { describe, expect, test } from "bun:test";
import { run } from "../src/main";
import type { Run, RunResult } from "../src/runner";
import { planSite, search, type SearchOptions } from "../src/search";
import { findPlace } from "../src/sites";
import { SITES } from "../src/taxonomy";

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
const base: SearchOptions = { sort: "relevance", sites: [...SITES], page: 1 };

describe("planSite", () => {
  test("passes the site's own category id and the shared flags", () => {
    expect(planSite("dba", { ...base, category: "cykler", query: "racer", maxPrice: 2000, sort: "newest" })).toEqual({
      args: ["listing", "search", "--category", "1.69.3963", "--query", "racer", "--max-price", "2000", "--sort", "newest", "--page", "1"],
      note: null,
    });
  });

  test("skips a site that has no category for the key", () => {
    expect(planSite("genbyg", { ...base, category: "cykler" })).toEqual({ skip: "category not on this site" });
  });

  test("a whole-site mapping sends no --category, and needs --query", () => {
    expect(planSite("genbyg", { ...base, category: "byggematerialer", query: "mursten" })).toEqual({
      args: ["listing", "search", "--query", "mursten", "--sort", "relevance", "--page", "1"],
      note: null,
    });
    expect("skip" in planSite("genbyg", { ...base, category: "byggematerialer" })).toBe(true);
  });

  test("--location goes to Facebook, DBA and Gul og Gratis, and is noted elsewhere", () => {
    const o = { ...base, query: "sofa", location: findPlace("aarhus")! };
    expect(planSite("facebook-marketplace", o)).toMatchObject({ args: expect.arrayContaining(["--location", "Aarhus"]) });
    expect(planSite("dba", o)).toMatchObject({ args: expect.arrayContaining(["--region", "0.200006"]) });
    expect(planSite("guloggratis", o)).toMatchObject({ args: expect.arrayContaining(["--region", "aarhus"]) });
    expect(planSite("vinted", o)).toMatchObject({ note: "--location not applied: this site has no location filter" });
  });

  test("Facebook has no page 2", () => {
    expect(planSite("facebook-marketplace", { ...base, query: "sofa", page: 2 })).toEqual({ skip: "Facebook has one page of results" });
  });
});

describe("search", () => {
  test("one site failing, timing out or crashing never fails the search", async () => {
    const { runner } = fake({
      vinted: { code: 5, stdout: JSON.stringify({ error: { kind: "network", message: "vinted.dk did not answer" } }), stderr: "", timedOut: false },
      sellpy: { code: null, stdout: "", stderr: "", timedOut: true },
      klaravik: { code: 1, stdout: "", stderr: "Segmentation fault\n", timedOut: false },
      dab: "throw",
      genbyg: { code: 0, stdout: "not json", stderr: "", timedOut: false },
    });
    const out = await search(runner, { ...base, query: "lampe" }, 90_000);
    const by = Object.fromEntries(out.sites.map((s) => [s.site, s]));
    expect(by.vinted).toEqual({ site: "vinted", status: "failed", reason: "network: vinted.dk did not answer", total: null, count: 0, exitCode: 5 });
    expect(by.sellpy).toMatchObject({ status: "failed", reason: "timed out after 90 s", exitCode: null });
    expect(by.klaravik).toMatchObject({ status: "failed", reason: "Segmentation fault", exitCode: 1 });
    expect(by.dab).toMatchObject({ status: "failed", reason: "skill dab is not in /nowhere", exitCode: null });
    expect(by.genbyg).toMatchObject({ status: "failed", reason: "unexpected output", exitCode: 0 });
    expect(by.dba).toEqual({ site: "dba", status: "ok", reason: null, total: 1, count: 1, exitCode: 0 });
    expect(out.listings.map((l) => l.site)).toEqual(["dba", "guloggratis", "facebook-marketplace", "rodekors-genbrug", "boerneloppen"]);
  });

  test("listings keep the shared fields only, with their site", async () => {
    const { runner } = fake({});
    const out = await search(runner, { ...base, query: "lampe", sites: ["dba"] });
    const { endsAt: _, ...shared } = listing("dba-1");
    expect(out.listings[0]).toStrictEqual({ site: "dba", ...shared } as never);
  });

  test("a listing that breaks the shared shape fails its site, not the search", async () => {
    const bad = { code: 0, stdout: JSON.stringify({ total: 1, listings: [{ id: 1 }] }), stderr: "", timedOut: false };
    const out = await search(fake({ dba: bad }).runner, { ...base, query: "x", sites: ["dba", "vinted"] });
    expect(out.sites[0]).toMatchObject({ site: "dba", status: "failed" });
    expect(out.sites[0]!.reason).toStartWith("unexpected output (listings.0.id");
    expect(out.sites[1]).toMatchObject({ site: "vinted", status: "ok", count: 1 });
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
    const out = await run(["search", "--query", "sofa", "--sites", "dba,vinted"], runner);
    expect(out.code).toBe(1);
    expect(out.error?.kind).toBe("failed");
    expect((out.error?.sites as { reason: string }[]).map((s) => s.reason)).toEqual(["network: down", "network: down"]);
  });

  test("input mistakes throw before any site runs", async () => {
    const { runner, calls } = fake({});
    for (const argv of [
      ["search"],
      ["search", "--category", "nope"],
      ["search", "--query", "x", "--sort", "cheapest"],
      ["search", "--query", "x", "--sites", "dba,ebay"],
      ["search", "--query", "x", "--location", "Paris"],
      ["search", "--query", "x", "--min-price", "500", "--max-price", "100"],
      ["search", "--query", "x", "--page", "0"],
      ["search", "--query"],
      ["search", "--color", "red"],
      ["show", "--site", "dba"],
      ["frobnicate"],
    ]) {
      await expect(run(argv, runner)).rejects.toThrow();
    }
    expect(calls).toEqual({});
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
