// second-hand-denmark: one search across the plugin's site skills, by uniform categories. Every command prints one
// JSON document on stdout; a failure prints {"error": {kind, message}} on stderr and exits 1 (bug or every site
// failed) or 2 (input). `check` exits 3 when a mapped category is gone; `show` passes the site's exit code on.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import site from "./site";
import { check } from "./check";
import { binaryPath, failureReason, runSite, skillsDir, type Run } from "./runner";
import { InputError, SITE_TIMEOUT_MS, SORTS, parseLocation, parseSites, search, type Sort } from "./search";
import { SITE_INFO } from "./sites";
import { CATEGORIES, SITES, fullSites, type SiteName } from "./taxonomy";

const EXIT = { ok: 0, bug: 1, input: 2, broken: 3 } as const;

type FlagSpec = Record<string, string>;
const COMMANDS: Record<string, { flags: FlagSpec; does: string }> = {
  categories: { flags: {}, does: "The uniform categories: key, Danish name, and each site's category id (null: not on that site; \"*\": the whole site, searched without a category; Genbyg and Børneloppen then need --query)" },
  search: {
    flags: {
      category: "a key from `categories` (required)",
      query: "free text (optional)",
      "min-price": "lowest price in whole kroner",
      "max-price": "highest price in whole kroner",
      sort: "relevance (default, the sites interleaved), newest, price-asc or price-desc",
      sites: "comma-separated site skills to search (default all but vinted, which only runs when named)",
      location: "a Danish town, village or postcode: narrows Facebook (centred on it), DBA, Gul og Gratis and Bilbasen (its region)",
      page: "1-based page, passed to every site",
    },
    does: "Search every site that has the category at once, private sellers and listings in Denmark only, and merge the listings",
  },
  show: { flags: { site: "the site skill a listing came from", id: "the listing's id or URL" }, does: "One listing in full, from its site's `listing show`" },
  sites: { flags: {}, does: "Each site skill: what it covers and its limits, its version, and whether its binary is installed" },
  check: { flags: {}, does: "Ask every site whether each mapped category id still exists; exit 3 when one is gone" },
  help: { flags: {}, does: "This list" },
  version: { flags: {}, does: "This skill's version" },
};

/** --name value and --name=value; every flag takes a value. */
export function parseFlags(spec: FlagSpec, argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith("--")) throw new InputError(`unexpected argument "${arg}"`);
    const eq = arg.indexOf("=");
    const name = arg.slice(2, eq < 0 ? undefined : eq);
    if (!(name in spec)) throw new InputError(`unknown flag --${name}; flags: ${Object.keys(spec).map((f) => `--${f}`).join(" ") || "none"}`);
    const value = eq < 0 ? argv[++i] : arg.slice(eq + 1);
    if (value === undefined || (eq < 0 && value.startsWith("--"))) throw new InputError(`--${name} needs a value`);
    out[name] = value;
  }
  return out;
}

function wholeNumber(name: string, value: string | undefined, min: number): number | undefined {
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min) throw new InputError(`--${name} must be a whole number from ${min}`);
  return n;
}

function skillVersion(skill: string): string | null {
  const md = join(skillsDir(), skill, "SKILL.md");
  if (!existsSync(md)) return null;
  return /^<!-- version: (\d+\.\d+\.\d+)/m.exec(readFileSync(md, "utf8"))?.[1] ?? null;
}

/** A site CLI's {"error": {kind, message, ...}} from its stdout, or null. */
function siteError(stdout: string): { kind: string; message: string; [k: string]: unknown } | null {
  try {
    const err = JSON.parse(stdout)?.error;
    return typeof err?.kind === "string" && typeof err?.message === "string" ? err : null;
  } catch {
    return null;
  }
}

type Outcome ={ doc: unknown; code: number; error?: { kind: string; message: string; [k: string]: unknown } };

export async function run(argv: string[], runner: Run = runSite): Promise<Outcome> {
  const [command = "help", ...rest] = argv;
  const spec = COMMANDS[command];
  if (!spec) throw new InputError(`unknown command "${command}"; commands: ${Object.keys(COMMANDS).join(", ")}`);
  const f = parseFlags(spec.flags, rest);
  switch (command) {
    case "help":
      return {
        doc: {
          skill: site.skill,
          version: site.version,
          commands: Object.entries(COMMANDS).map(([name, c]) => ({ name, does: c.does, flags: c.flags })),
          exitCodes: { 0: "ok", 1: "bug, or every site failed", 2: "input", 3: "check: a mapped category is gone" },
        },
        code: EXIT.ok,
      };
    case "version":
      return { doc: { skill: site.skill, version: site.version }, code: EXIT.ok };
    case "categories":
      return { doc: { categories: CATEGORIES.map((c) => ({ key: c.key, name: c.name, sites: fullSites(c) })) }, code: EXIT.ok };
    case "sites":
      return {
        doc: {
          sites: SITES.map((s) => {
            const bin = binaryPath(s);
            return { name: s, site: SITE_INFO[s].site, binary: bin, installed: existsSync(bin), version: skillVersion(s), scopeNote: SITE_INFO[s].scopeNote };
          }),
        },
        code: EXIT.ok,
      };
    case "search": {
      if (!f.category) throw new InputError(`give --category, one of: ${CATEGORIES.map((c) => c.key).join(", ")}`);
      if (!CATEGORIES.some((c) => c.key === f.category)) {
        throw new InputError(`unknown --category "${f.category}"; keys: ${CATEGORIES.map((c) => c.key).join(", ")}`);
      }
      const sort = (f.sort ?? "relevance") as Sort;
      if (!SORTS.includes(sort)) throw new InputError(`--sort must be one of ${SORTS.join(", ")}`);
      const minPrice = wholeNumber("min-price", f["min-price"], 0);
      const maxPrice = wholeNumber("max-price", f["max-price"], 0);
      if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) throw new InputError("--min-price is above --max-price");
      const doc = await search(runner, {
        query: f.query,
        category: f.category,
        minPrice,
        maxPrice,
        sort,
        sites: parseSites(f.sites),
        location: parseLocation(f.location),
        page: wholeNumber("page", f.page, 1) ?? 1,
      });
      const ran = doc.sites.filter((s) => s.status !== "skipped");
      if (ran.length && ran.every((s) => s.status === "failed")) {
        return { doc: null, code: EXIT.bug, error: { kind: "failed", message: "every site failed; see sites[] for each reason", sites: doc.sites } };
      }
      return { doc, code: EXIT.ok };
    }
    case "show": {
      if (!f.site || !f.id) throw new InputError("give --site and --id, from a `search` listing");
      if (!(SITES as readonly string[]).includes(f.site)) throw new InputError(`unknown --site "${f.site}"; sites: ${SITES.join(", ")}`);
      const r = await runner(f.site as SiteName, ["listing", "show", "--id", f.id], SITE_TIMEOUT_MS);
      if (r.code === 0) return { doc: JSON.parse(r.stdout), code: EXIT.ok };
      const code = r.code ?? EXIT.bug;
      // The site's own envelope (kind drift/network/input/bug, blocked, next) is passed on, so its SKILL.md applies.
      const own = siteError(r.stdout);
      if (own) return { doc: null, code, error: { ...own, site: f.site, exitCode: r.code } };
      return { doc: null, code, error: { kind: code === 2 ? "input" : "failed", message: `${f.site}: ${failureReason(r, SITE_TIMEOUT_MS)}`, site: f.site, exitCode: r.code } };
    }
    case "check": {
      const doc = await check(runner);
      return { doc, code: doc.broken.length ? EXIT.broken : doc.failed.length ? EXIT.bug : EXIT.ok };
    }
  }
  throw new Error(`command ${command} has no case`);
}

function write(stream: NodeJS.WriteStream, text: string): Promise<void> {
  // A closed pipe also emits "error", which ends the process with a stack trace when nothing listens.
  if (stream.listenerCount("error") === 0) stream.on("error", () => {});
  return new Promise((resolve) => stream.write(text, () => resolve()));
}

export async function main(argv: string[]): Promise<never> {
  let out: Outcome;
  try {
    out = await run(argv);
  } catch (e) {
    out =
      e instanceof InputError
        ? { doc: null, code: EXIT.input, error: { kind: "input", message: e.message } }
        : { doc: null, code: EXIT.bug, error: { kind: "bug", message: (e as Error)?.message ?? String(e) } };
  }
  if (out.doc !== null) await write(process.stdout, JSON.stringify(out.doc, null, 2) + "\n");
  if (out.error) await write(process.stderr, JSON.stringify({ error: { ...out.error, version: site.version } }, null, 2) + "\n");
  process.exit(out.code);
}

/** True when this module is the one Bun started (plain import.meta.main is false in a Windows binary). */
const isEntry = () => import.meta.path.replaceAll("\\", "/") === Bun.main.replaceAll("\\", "/");
if (isEntry()) await main(process.argv.slice(2));
