import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { CATEGORIES, SITES, WHOLE_SITE, mappedIds, parentOf, type SiteName } from "../src/taxonomy";

const skills = join(import.meta.dir, "..", "..", "..");

describe("the category map", () => {
  test("keys are unique ascii kebab-case with a Danish name", () => {
    const keys = CATEGORIES.map((c) => c.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const c of CATEGORIES) {
      expect(c.key).toMatch(/^[a-z]+(-[a-z]+)*$/);
      expect(c.name.trim().length).toBeGreaterThan(0);
    }
  });

  test("every key is on at least two sites, with string or null ids", () => {
    for (const c of CATEGORIES) {
      const mapped = Object.values(c.sites).filter((id) => id !== null && id !== undefined);
      expect({ key: c.key, sites: mapped.length >= 2 }).toEqual({ key: c.key, sites: true });
      for (const [site, id] of Object.entries(c.sites)) {
        expect((SITES as readonly string[]).includes(site)).toBe(true);
        expect(id === null || (typeof id === "string" && id.length > 0)).toBe(true);
      }
    }
  });

  test("every site is a skill folder of the plugin", () => {
    for (const site of SITES) expect({ site, skill: existsSync(join(skills, site, "SKILL.md")) }).toEqual({ site, skill: true });
  });
});

describe("parentOf", () => {
  test("reads the parent from the site's id format", () => {
    expect(parentOf("dba", "0.78")).toBe(null);
    expect(parentOf("dba", "1.78.7756")).toBe("0.78");
    expect(parentOf("dba", "2.69.3963.257")).toBe("1.69.3963");
    expect(parentOf("guloggratis", "bolig-og-have/mobler")).toBe("bolig-og-have");
    expect(parentOf("genbyg", "a/b/c")).toBe("a/b");
    expect(parentOf("sellpy", "Ting > Indretning > Møbler")).toBe("Ting > Indretning");
    expect(parentOf("sellpy", "Kvinder")).toBe(null);
    expect(parentOf("vinted", "3834")).toBe("1934");
    expect(parentOf("facebook-marketplace", "furniture")).toBe("home");
    expect(parentOf("facebook-marketplace", "apparel")).toBe(null);
    expect(parentOf("rodekors-genbrug", "294970327214")).toBe(null);
  });
});

// Offline: tests/fixtures/<site>-categories.json is each site's real `category list` output, recorded with
// tests/record-fixtures.ts. `check` asks the live sites the same question.
describe("every mapped id is in its site's recorded category list", () => {
  const fixture = (site: SiteName): { id: string; parentId: string | null }[] =>
    JSON.parse(readFileSync(join(import.meta.dir, "fixtures", `${site}-categories.json`), "utf8")).categories;
  for (const site of SITES) {
    test(site, () => {
      const rows = fixture(site);
      for (const m of mappedIds().filter((m) => m.site === site)) {
        const row = rows.find((r) => r.id === m.id);
        expect({ key: m.key, id: m.id, found: !!row }).toEqual({ key: m.key, id: m.id, found: true });
        expect({ id: m.id, parentId: row!.parentId }).toEqual({ id: m.id, parentId: parentOf(site, m.id) });
      }
    });
  }

  test("WHOLE_SITE is only used where a site has no single category for the key", () => {
    const whole = CATEGORIES.flatMap((c) => Object.entries(c.sites).filter(([, id]) => id === WHOLE_SITE).map(([s]) => `${c.key}:${s}`));
    expect(whole.sort()).toEqual(["boern:boerneloppen", "byggematerialer:genbyg", "maskiner:klaravik"]);
  });
});
