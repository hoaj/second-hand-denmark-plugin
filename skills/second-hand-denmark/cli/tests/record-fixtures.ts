// bun tests/record-fixtures.ts [site...]
// Records tests/fixtures/<site>-categories.json from each site's live `category list`: the lists that hold the mapped
// ids (the same calls `check` makes), merged into one. Run it after changing the map in src/taxonomy.ts.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { fetchLists, parentsFor } from "../src/check";
import { runSite } from "../src/runner";
import { SITES, type SiteName } from "../src/taxonomy";

const wanted = (process.argv.length > 2 ? process.argv.slice(2) : SITES) as SiteName[];
await Promise.all(
  wanted.map(async (site) => {
    const fetched = await fetchLists(runSite, site, parentsFor(site));
    const failed = fetched.filter((f) => "error" in f);
    if (failed.length) {
      console.error(`${site}: not recorded, ${failed.map((f) => `${f.parent ?? "(top)"}: ${"error" in f ? f.error : ""}`).join("; ")}`);
      process.exitCode = 1;
      return;
    }
    const categories = fetched.flatMap((f) => ("categories" in f ? f.categories : []));
    writeFileSync(join(import.meta.dir, "fixtures", `${site}-categories.json`), JSON.stringify({ site, categories }, null, 2) + "\n");
    console.error(`${site}: ${categories.length} categories from ${fetched.length} list(s)`);
  }),
);
