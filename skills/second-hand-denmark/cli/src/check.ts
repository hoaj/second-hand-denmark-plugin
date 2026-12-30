// `check`: asks every site's live `category list` (with --parent where the id sits deeper) whether each mapped id still
// exists. One call per site and parent; the sites at once, each site's calls one after another.
import { z } from "zod";
import { failureReason, type Run } from "./runner";
import { SITES, mappedIds, parentOf, type SiteName } from "./taxonomy";

export const CHECK_TIMEOUT_MS = 90_000;

export const CategoryRow = z.object({ id: z.string(), name: z.string(), parentId: z.string().nullable(), count: z.number().nullable() });
export type CategoryRow = z.infer<typeof CategoryRow>;
const ListOutput = z.object({ categories: z.array(CategoryRow) });

/** A site's list under one parent (null: the top level), or why it could not be read; `exitCode` 2 means an unknown parent. */
export type Fetched = { parent: string | null; categories: CategoryRow[] } | { parent: string | null; error: string; exitCode: number | null };

/** The parents whose lists hold the site's mapped ids. */
export function parentsFor(site: SiteName): (string | null)[] {
  return [...new Set(mappedIds().filter((m) => m.site === site).map((m) => parentOf(site, m.id)))];
}

export async function fetchLists(run: Run, site: SiteName, parents: (string | null)[], timeoutMs = CHECK_TIMEOUT_MS): Promise<Fetched[]> {
  const out: Fetched[] = [];
  for (const parent of parents) {
    const args = ["category", "list", ...(parent === null ? [] : ["--parent", parent])];
    try {
      const r = await run(site, args, timeoutMs);
      if (r.code !== 0) {
        out.push({ parent, error: failureReason(r, timeoutMs), exitCode: r.code });
        continue;
      }
      const parsed = ListOutput.safeParse(JSON.parse(r.stdout));
      if (parsed.success) out.push({ parent, categories: parsed.data.categories });
      else out.push({ parent, error: "unexpected output", exitCode: 0 });
    } catch (e) {
      out.push({ parent, error: (e as Error).message, exitCode: null });
    }
  }
  return out;
}

export async function check(run: Run, sites: readonly SiteName[] = SITES) {
  const lists = await Promise.all(sites.map(async (site) => [site, await fetchLists(run, site, parentsFor(site))] as const));
  const broken: { key: string; site: SiteName; id: string }[] = [];
  const failed: { site: SiteName; parent: string | null; reason: string }[] = [];
  for (const [site, fetched] of lists) {
    for (const f of fetched) {
      // exit 2: the site does not know the parent, so nothing mapped under it exists any more
      if ("error" in f && f.exitCode !== 2) failed.push({ site, parent: f.parent, reason: f.error });
    }
    for (const m of mappedIds().filter((m) => m.site === site)) {
      const f = fetched.find((x) => x.parent === parentOf(site, m.id));
      if (!f || ("error" in f && f.exitCode !== 2)) continue;
      if ("error" in f || !f.categories.some((c) => c.id === m.id)) broken.push(m);
    }
  }
  return { ok: broken.length === 0 && failed.length === 0, broken, failed };
}
