# second-hand-denmark

Search Denmark's second-hand marketplaces (DBA, Gul og Gratis, Vinted, Facebook Marketplace and more), one CLI skill per site plus one search across them all.

A plugin for coding agents (Claude Code, Cursor, Codex, GitHub Copilot CLI). Each CLI skill in `skills/` wraps one site with a small compiled CLI that your agent runs for you. It notices when the site changes (Drift) and, once you agree, reports it here so it gets fixed.

**Maintainer:** [@hoaj](https://github.com/hoaj). Generated with [site-cli-creator](https://github.com/hoaj/site-cli-creator).

## Search every site at once

The `second-hand-denmark` skill searches all the sites below in one go, except Vinted, which it searches only when asked (its Denmark-only check leaves few listings and takes about 20 s). It has its own set of 38 Danish categories (`moebler`, `cykler`, `toej-dame`, `elektronik`, `biler`, `baade`, ...), each mapped to the closest category on every site that has one, so one category reaches DBA's `0.78`, Gul og Gratis' `bolig-og-have/mobler` and Facebook's `furniture` alike. Every search names one category, which leaves out the sites that have nothing in it (no Bilbasen for a sofa, no Vinted for a car). It runs the sites' own CLI skills side by side, keeps going when one site fails, and merges the listings: interleaved site by site, or sorted by newest or price.

Only listings in Denmark (Færøerne and Grønland included) come out: each site skill leaves out the rest by itself. On the marketplaces where private people and dealers mix (DBA, Gul og Gratis, Vinted, Bilbasen, Facebook) the search asks for private sellers only, and drops any listing a site marks as a business's; Facebook cannot tell the two apart, so its listings may include dealers'. The second-hand businesses (Sellpy, Røde Kors Genbrug, Børneloppen, Genbyg, dab, Klaravik) are searched as they are: they sell used goods themselves. The vehicle categories (cars, vans, boats and the rest) hold private sellers only, so dab's and Klaravik's company auctions are not in them.

```
second-hand-denmark categories                      # the categories and each site's id for them
second-hand-denmark search --category moebler --query sofa --max-price 2000 --sort price-asc
second-hand-denmark search --category legetoej --query lego --location Viborg
second-hand-denmark search --category biler --max-price 60000
second-hand-denmark show --site dba --id <url from a listing>
second-hand-denmark sites                           # what each site covers, and its limits
second-hand-denmark check                           # every mapped category still exists on its site?
```

Your agent runs it for you: ask it to find a used item, and it picks the category. Each site skill can also be used on its own, with the site's own filters. The search skill has no `mcp` mode or remote deploy: those are per site skill, and it is left out of the daily drift check (`check` above asks the sites about its category map).

### Sites

| Skill | Site | Covers | Limits |
|---|---|---|---|
| `dba` | [dba.dk](https://www.dba.dk) | DBA's Markedspladsen and its vehicles (cars, motorcycles, scooters, ATVs, boats, caravans, motorhomes, trucks, machinery); for sale, given away, wanted; private sellers unless `--seller` says otherwise; Danish regions only | About 50 a page, 50 pages; condition only in `listing show`; filters by region or town, not radius; no property or jobs |
| `guloggratis` | [guloggratis.dk](https://www.guloggratis.dk) | All categories, vehicles and boats included; private sellers unless `--seller` says otherwise; listings the site places in Denmark only | Up to 60 a page; a radius search needs a street address |
| `facebook-marketplace` | [facebook.com/marketplace](https://www.facebook.com/marketplace) | Marketplace in Denmark, read signed out, from any Danish town, village or postcode; Danish listings only | About 100 listings a search from several page loads; cannot tell private sellers from businesses; no vehicle category; needs Chrome; a sign-in wall when asked often |
| `vinted` | [vinted.dk](https://www.vinted.dk) | Clothes, kids' things, books, home, electronics; sellers in Denmark only, private unless `--seller` says otherwise | Up to 12 a page, often fewer (most of Vinted's listings are foreign); about 15 listing pages a minute; no location or dates |
| `bilbasen` | [bilbasen.dk](https://www.bilbasen.dk) | Used cars, vans, buses, trucks and motorhomes for sale (no leasing); private sellers unless `--seller` says otherwise; Danish listings only | 30 a page; no dates or condition in a search; no motorcycles, caravans or boats |
| `sellpy` | [sellpy.dk](https://www.sellpy.dk) | One reseller's shop, mostly clothes, also home, media and toys | At most 2,400 hits; free text matches broadly |
| `rodekors-genbrug` | [rodekorsgenbrug.dk](https://rodekorsgenbrug.dk) | Red Cross charity shops' webshop, about 21,500 items | Items in stock only; no region filter; furniture is mostly collected |
| `boerneloppen` | [boerneloppen.dk](https://boerneloppen.dk) | Children's goods from 16 stores' private stand renters | 20 a page; no total, dates or price filter; items sell within days |
| `genbyg` | [genbyg.dk](https://genbyg.dk) | One business's reclaimed building materials, Kastrup | Price filters work within a page; browsing a category without words needs a leaf category |
| `dab` | [auktionshuset.dk](https://www.auktionshuset.dk) | Online auctions of businesses' surplus and bankruptcies | Prices are current bids; a word search without a category reaches 3 auctions |
| `klaravik` | [klaravik.dk](https://www.klaravik.dk) | Timed auctions of used machines, tools and vehicles | Prices are current bids; price filters work within a page |

### Terms

Each skill reads only public pages or the public APIs the sites' own pages call, signed out, a few requests per command, and returns no seller details. Several sites do not invite this, and the maintainer chose to build those skills anyway. DBA's terms and robots.txt (which disallows its `sort=` search URLs) do not invite automated access; the dba skill sends one read-only request per command (two for a vehicle search by make or fuel) under an honest user-agent. Gul og Gratis' API host (api.guloggratis.dk, which www.guloggratis.dk's own pages call) disallows crawlers in its robots.txt; the guloggratis skill sends a few requests per command (a few more with `--zipcode` or `--address`, to leave out listings abroad), never view counters or mutations. Vinted's terms forbid bots and scraping without its permission, and its robots.txt bars AI crawlers; the vinted skill sends only GETs, about one front-page request a day for an anonymous token, then one search request and up to 12 listing pages per search (to see which sellers are in Denmark). Facebook's terms (section 3.2) and robots.txt forbid automated reading of Marketplace; the facebook-marketplace skill reads signed out from a real Chrome page, a few ordinary searches a few seconds apart (5 by default, at most 10) per command, and should be used sparingly. The bilbasen skill reads the search API that bilbasen.dk's own pages call and, for one listing, the API its server renders the listing page from, which the page's own scripts never call; Bilbasen's robots.txt disallows /api/ and query URLs for crawlers, and including the site was the maintainer's decision. Auktionshuset dab's terms (section 8) forbid automated copying or monitoring without written permission, and its robots.txt disallows the site-wide lot search with a query string; the dab skill reads only public category, auction and lot pages and never that search. Børneloppen's robots.txt only disallows /admin, but its terms forbid disruptive external tools and copying or commercialising the site's content without consent; the boerneloppen skill is personal and read-only, a page at a time at the user's request. Genbyg's robots.txt disallows only /admin/ and its terms say nothing about automated access. Sellpy is read through the hosted Algolia search its own pages use, with the public search-only key the site ships; its robots.txt allows the /search and /item pages and does not cover the Algolia host, and its terms say nothing about automated reading. Røde Kors Genbrug runs the standard Shopify robots.txt, which allows product and search pages, its terms say nothing about automated access, and the skill reads the shop's public Clerk.io search API with the key the site's pages use. Klaravik's robots.txt allows /auction/ and its purchase terms say nothing about automated access.

## Requirements

- `curl`, which macOS, Linux and Git Bash on Windows already have. The CLI binaries download over HTTPS from this repo's public releases, with no GitHub account.
- [GitHub CLI](https://cli.github.com), logged in (`gh auth login`), only to report a problem with the Feedback skill, or to install from [`hoaj/second-hand-denmark-plugin`](https://github.com/hoaj/second-hand-denmark-plugin) if it is private (then you also need read access).
- [Google Chrome](https://www.google.com/chrome/), for CLI skills that sign in to a site, have write commands, or send requests from or read the site's pages in Chrome. The skill tells you when it needs it.
- macOS (Apple silicon or Intel), Linux (x64 or arm64) or Windows x64. On Windows the install step runs in Git Bash.

## Install

This repo is its own plugin marketplace, named `second-hand-denmark`: add the marketplace, then install the plugin from it.

### Claude Code

```
/plugin marketplace add hoaj/second-hand-denmark-plugin
/plugin install second-hand-denmark@second-hand-denmark
```

### Cursor

Settings → Plugins → Add marketplace → `hoaj/second-hand-denmark-plugin`, then install **second-hand-denmark**.

### Codex

```
codex plugin marketplace add hoaj/second-hand-denmark-plugin
codex plugin install second-hand-denmark
```

### GitHub Copilot CLI

```
copilot plugin marketplace add hoaj/second-hand-denmark-plugin
copilot plugin install second-hand-denmark@second-hand-denmark
```

There is no setup step. The first time your agent uses a CLI skill, it runs that skill's `install.sh`, which downloads the binary matching the skill's version into the skill's `bin/` folder. Skills that need a login open Chrome once for you to sign in.

### Any MCP client (Claude Desktop, Cursor, …)

Every CLI skill's binary is also an MCP server: `skills/<skill>/bin/<skill> mcp` serves the same Tasks as tools over stdio, with the same login, Drift checks and dry runs for writes. Clone this repo, get the binary once with `bash skills/<skill>/install.sh`, then add it to your client:

```json
{ "mcpServers": { "<skill>": { "command": "/path/to/second-hand-denmark/skills/<skill>/bin/<skill>", "args": ["mcp"] } } }
```

Claude Code: `claude mcp add <skill> -- /path/to/second-hand-denmark/skills/<skill>/bin/<skill> mcp` (the plugin above is the better fit there: it also brings the skills' guidance). Your session stays on your machine, in the same state dir the CLI uses.

### Remote mode (claude.ai and the phone)

To use a CLI skill from claude.ai or your phone, it has to run on a server you control. Ask your agent to deploy it: the `second-hand-denmark-deploy` skill walks through Railway, one server per CLI skill. You choose an Owner password that signs your clients in (the skill can generate one), give the server your Session on its Setup page (`/setup`), and add the server's `/mcp` address as a custom connector. It is for your own account only. A connector added in claude.ai also shows up in Claude Code; if you run the CLI skill's local `mcp` there too, turn the claude.ai one off with `/mcp`, or all claude.ai connectors with `"disableClaudeAiConnectors": true` in `~/.claude/settings.json`.

## Update

Update the plugin in your agent's plugin manager (Claude Code: `/plugin update second-hand-denmark`). A new version lands in a new folder, so the agent downloads the matching binary on first use. Right after a release, the binary can take a few minutes to build; `install.sh` says so when it is not there yet.

## Report a problem

Ask your agent to "report this". The `second-hand-denmark-feedback` skill drafts a GitHub issue on `hoaj/second-hand-denmark-plugin` from the CLI's error output (shapes and type names, never your data), shows it to you, and files it only when you say yes. It also files requests for things the plugin cannot do yet.

To check whether the site changed or the problem is on your side, ask your agent to run the skill's `check` command.

## Maintaining

Changes are made with the site-cli-creator generator (`add-skill`, `add-task`, `fix`). Every change to what is released bumps the version (`bun run bump <patch|minor|major>`); merging it to `main` builds and publishes the release.

### Daily drift check

`.github/workflows/drift-check.yml` runs every CLI skill's read-only `check` against its site each morning (and on demand: `gh workflow run drift-check.yml`), with the released binary. Drift opens an issue titled with its Fingerprint and labelled `drift`, the same issue a user's report would file, for `fix`; a failing check opens a `bug`, and an expired CI session a `ci-session` issue.

Every CLI skill is in it unless its `site.ts` says `dailyCheck: false` (the answer you gave when it was added; change it there and bump to change it). A skill with a login is checked only with a CI session stored as the secret `SESSION_<PLUGIN>_<SKILL>` (upper case, `-` as `_`), which `drift-check.yml` passes to the check by name (`add-skill` writes the line; a login skill without one turns the run red); until then it is skipped with a notice. Make it with a sign-in of its own, never a copy of your own `session.json` (the two would share a refresh token, and whichever renews first spends the other's):

```sh
(cd skills/<skill> && export SITE_CLI_HOME="$(mktemp -d)" && bin/<skill> login && gh secret set SESSION_<PLUGIN>_<SKILL> --repo hoaj/second-hand-denmark-plugin < "$SITE_CLI_HOME/session.json"; rm -rf "$SITE_CLI_HOME")
```

A site whose sign-in lasts only hours, or that rotates its refresh token on every renewal, needs this again when the check opens a `ci-session` issue.

A CI login with several accounts is checked for the one in the secret `ACCOUNT_<PLUGIN>_<SKILL>` (an id as `--account` takes it); without it, `check` stops at the account choice and the run opens a `check: … (input)` issue.

A site that shows signed-out visitors its sign-in page now and then (`signInWall` in `site.ts`) is only in the run's summary on such a day; when the check has seen that page on every run for a day, it opens a `check: … (sign-in-wall)` issue: the site may now want a sign-in for that content. A site whose Imunify360 refuses the runner's address is handled the same way, but opens its `check: … (blocked)` issue only after three days.

A run that could not check a skill at all (no released binary to install, a crash) is red, so GitHub tells you. GitHub turns a scheduled workflow off after 60 days with no activity in the repo; turn it back on with `gh workflow enable drift-check.yml --repo hoaj/second-hand-denmark-plugin`.
