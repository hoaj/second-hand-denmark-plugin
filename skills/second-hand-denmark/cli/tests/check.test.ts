import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { check } from "../src/check";
import type { Run } from "../src/runner";
import { mappedIds } from "../src/taxonomy";

/** Answers `category list [--parent p]` from the recorded fixtures. */
const fromFixtures =
  (drop: string[] = []): Run =>
  async (site, args) => {
    const parent = args[2] === "--parent" ? args[3]! : null;
    const rows = JSON.parse(readFileSync(join(import.meta.dir, "fixtures", `${site}-categories.json`), "utf8")).categories as { id: string; parentId: string | null }[];
    const categories = rows.filter((r) => r.parentId === parent && !drop.includes(r.id));
    return { code: 0, stdout: JSON.stringify({ site, categories }), stderr: "", timedOut: false };
  };

test("check passes when every mapped id is listed", async () => {
  expect(await check(fromFixtures())).toEqual({ ok: true, broken: [], failed: [] });
});

test("an id the site no longer lists is broken", async () => {
  const out = await check(fromFixtures(["1.69.3963"]));
  expect(out.ok).toBe(false);
  expect(out.broken).toEqual([{ key: "cykler", site: "dba", id: "1.69.3963" }]);
});

test("an unknown parent (exit 2) breaks the ids under it; a site that does not answer is failed, not broken", async () => {
  const runner: Run = async (site, args) => {
    if (site === "vinted" && args[3] === "1934") return { code: 2, stdout: JSON.stringify({ error: { kind: "input", message: "unknown --parent" } }), stderr: "", timedOut: false };
    if (site === "dab") return { code: 5, stdout: JSON.stringify({ error: { kind: "network", message: "down" } }), stderr: "", timedOut: false };
    return fromFixtures()(site, args, 1000);
  };
  const out = await check(runner);
  expect(out.broken).toEqual([{ key: "belysning", site: "vinted", id: "3834" }]);
  expect(out.failed).toEqual([{ site: "dab", parent: null, reason: "network: down" }]);
  expect(mappedIds().some((m) => m.site === "dab")).toBe(true);
});
