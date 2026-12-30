---
name: dba
description: "Use when the user wants to search second-hand listings on DBA (dba.dk), Denmark's largest marketplace (Markedspladsen), by words, category, price, region, condition, seller type and listing type (for sale, given away, wanted), read one listing in full, or list its categories with counts. Read-only, no login."
---
<!-- version: 0.1.0 -->

# dba

- `bin/dba` (`bin/dba.exe` on Windows) in this skill's folder is a CLI for https://www.dba.dk; below, `dba` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `dba category list` | `[--parent <parent>]` a category id from this list: its subcategories instead of the top level | DBA's marketplace categories, one level at a time, with how many listings each holds |
| `dba listing search` | `[--query <query>]` free text (optional when --category is given)<br>`[--category <category>]` a category id as `category list` prints it (0.78, 1.78.7756, 2.78.7756.8374)<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page; DBA stops at page 50<br>`[--region <region>]` a location id: a region (0.200001 København og omegn, 0.200006 Østjylland; SKILL.md lists them) or a town (1.200001.<n>)<br>`[--condition <new\|like-new\|good\|worn\|for-repair>]` new, like-new, good, worn or for-repair<br>`[--seller <private\|business>]` private or business sellers only<br>`[--type <sale\|free\|wanted>]` for sale (sale), given away (free) or wanted to buy (wanted); all when left out | Search DBA's marketplace by text, category, price, region, condition, seller and listing type; about 50 listings a page |
| `dba listing show` | `--id <id>` the listing's id or its dba.dk URL, as `listing search` lists them | One listing: title, price, description, condition, location, images, category, attributes and whether it is sold |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

`--region` takes a region id: `0.200001` København og omegn, `0.200002` Nordsjælland, `0.200003` Vestsjælland, `0.200004` Sydsjælland og Lolland-Falster, `0.200005` Nordjylland, `0.200006` Østjylland, `0.200007` Midt- og Vestjylland, `0.200008` Syd- og Sønderjylland, `0.200009` Fyn, `0.200010` Bornholm, `0.200011` Færøerne, `0.200012` Grønland. A town id (`1.<region>.<n>`) works too, as dba.dk puts it in its search URLs.

`--category` ids have three levels (`0.78` Møbler og indretning, `1.78.7756` Sofaer og lænestole, `2.78.7756.8374` Sofaer): take them from `category list`, then `category list --parent <id>` for the next level.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/dba` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `dba help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `dba check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Anything about the seller: the CLI returns no seller name, profile, contact details or rating, only whether the seller is private or a business, and a listing's location without its street (postcode and town). Messaging a seller, buying (Fiks færdig, Køb nu), making an offer, favourites and saved searches are done on the site.
- Cars, motorcycles, boats, property and jobs: the CLI covers only DBA's marketplace (Markedspladsen), not its vehicle, property or job sections.
- More than 50 pages of results: DBA stops there (about 50 listings a page); narrow the search instead.
- A listing's condition in search results: it is always null there; `listing show` has it. The date a listing was first published: `listing show`'s `publishedAt` is when it was last edited.
- A radius search around a postcode or address: only regions and towns.
- Listings outside DBA: other Danish second-hand sites are other skills of this plugin.
<!-- never:start -->
- Buying, paying or making an offer (Fiks færdig, Køb nu, Giv et bud) is the user's own, on dba.dk. The CLI never sends `/recommerce/buy/*`; the user does it on the site.
- Messaging a seller is the user's own, on dba.dk. The CLI never sends `/messages*`; the user does it on the site.
- Contacting a seller is the user's own, on dba.dk. The CLI never sends `/contact*`; the user does it on the site.
- Favouriting a listing is the user's own, on dba.dk. The CLI never sends `/favorite-frontend-api/*`; the user does it on the site.
- Creating or editing a listing is the user's own, on dba.dk. The CLI never sends `/create-item*`; the user does it on the site.
- Reporting a listing is the user's own, on dba.dk. The CLI never sends `/report*`; the user does it on the site.
- Seller profiles hold personal data, which this plugin never reads. The CLI never sends `/profile*`; the user does it on the site.
- Every write (buying, bidding, messaging, favouriting, listing, view counters) is the user's own, on dba.dk. The CLI never sends `POST /*`; the user does it on the site.
- Every write is the user's own, on dba.dk. The CLI never sends `PUT /*`; the user does it on the site.
- Every write is the user's own, on dba.dk. The CLI never sends `PATCH /*`; the user does it on the site.
- Every write is the user's own, on dba.dk. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
