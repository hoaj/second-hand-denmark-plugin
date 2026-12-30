---
name: facebook-marketplace
description: "Use when the user wants to search second-hand listings on Facebook Marketplace (facebook.com/marketplace) near any Danish town, village or postcode, by words, category, price, radius, condition and age, read one listing in full (price, description, condition, photos, place, sold or not), or list its categories and the Danish places it searches from. Read-only, signed out, Danish listings only, up to about 100 results a search."
---
<!-- version: 0.2.2 -->

# facebook-marketplace

- `bin/facebook-marketplace` (`bin/facebook-marketplace.exe` on Windows) in this skill's folder is a CLI for https://www.facebook.com; below, `facebook-marketplace` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `facebook-marketplace category list` | `[--parent <parent>]` a category id: list its children instead of the top level | Marketplace categories (a built-in table of Facebook's slugs): top level, or one category's children with --parent |
| `facebook-marketplace listing search` | `[--query <query>]` free text (optional when --category is given)<br>`[--category <category>]` a category id as `category list` prints it (furniture, bicycles, electronics)<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page: each page is another set of price bands (hasMore says whether one is left)<br>`[--location <location>]` a Danish town, village or postcode as `location list` prints it (default København; `Viby, Aarhus` when names repeat), or a Facebook city-page id<br>`[--radius <n>]` search radius in km around --location (Facebook's default 65); Facebook does not hold to it strictly<br>`[--condition <new\|used-like-new\|used-good\|used-fair>]` new, used-like-new, used-good or used-fair<br>`[--days-since-listed <n>]` only listings from the last n days<br>`[--seller <private\|business\|all>]` all (default and the only value Facebook supports: its search does not tell private sellers from businesses)<br>`[--max-loads <n>]` page loads per run, 1-10 (default 5): each gives up to 24 listings, a few seconds apart | Search Facebook Marketplace near any Danish town or postcode by text, category, price, radius, condition and age; one run merges several ordinary searches (price bands) for up to ~100 listings, Danish ones only |
| `facebook-marketplace listing show` | `--id <id>` a listing id or its URL, as `listing search` prints them | One Marketplace listing: price, description, condition, photos, place, category, sold or not (no seller data) |
| `facebook-marketplace location list` | `[--query <query>]` only places whose name or municipality contains this, or whose postcode starts with it | The Danish towns, villages and postcodes `listing search --location` takes (a built-in table), each with the Facebook city page its search is centred on; places more than 40 km from one (Anholt) cannot be searched |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/facebook-marketplace` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `facebook-marketplace help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `facebook-marketplace check` and report what it prints |

No listings for a word is Facebook's own answer, not a failure: signed out, its search finds nothing for some words that plainly have listings (`vandhane`, `armatur`) and finds them under a related word (`køkkenarmatur`, `hane`, a brand such as `grohe`). Try one or two such words before telling the user Facebook has none.

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Hundreds of results at once: signed out, Facebook shows 24 listings a search and a login dialog over the rest, which the CLI never gets past. So one `listing search` runs the search as asked and then the same search in price bands cut where its prices fall, or from the dearest price it showed up with `--sort price-asc` (from the cheapest down with `price-desc`) (`--max-loads`, default 5 page loads a few seconds apart, about 100 listings), merged without repeats; `--page 2` runs the next set of bands, while `hasMore` is true. With `--max-loads 1` each page is one load. `total` is null. Keep `--max-loads` low and pages few: Facebook shows its sign-in page to a signed-out address that asks much. If it does part way through, the command returns what it found with a `note` and `hasMore` true.
- Anything about the seller: the CLI returns no seller name, profile, picture, rating or contact. Facebook's search does not tell private sellers from businesses (a car dealer posts from a person's profile too: every seller in the search data is a user), so `sellerType` is always null and only `--seller all` (the default) works; `--seller private` or `business` exits 2. Search results' `condition` is always null (`listing show` has it).
- Listings outside Denmark: never shown. Facebook gives a Swedish or German listing a state ("M" for Skåne) and a country in its city page's name ("Malmö, Sweden"), and the CLI drops it, as it drops a listing with no place at all. `listing show` keeps a listing whose page names a Danish country ("Aarhus, Danmark"), a Danish town and municipality ("Toftlund, Tønder", "Rønne, Bornholm") or a known Danish city page, and exits 2 for any other. Faroese and Greenlandic listings count as Danish.
- Places outside `location list`, and Anholt (no Facebook city page within 40 km: exit 2; `searchable` is false there). The table holds every Danish town, village and city district GeoNames knows and every postcode; a few summer-house areas are missing by name: give their postcode. A search is centred on the Facebook city page nearest to the place (`facebookCity`, `distanceKm`), and Facebook fills a search to 24 from further away when the place has fewer matches, whatever `--radius` says.
- Vehicles, property rentals and jobs: their Marketplace pages carry no search feed this CLI reads; only the categories in `category list`.
- Anything that needs a Facebook login: saved searches, the user's own listings, groups' sale posts, messages.
- A sign-in wall (exit 5, `blocked: "sign-in-wall"`): Facebook shows it to a signed-out address that has asked much lately. Keep searches few.
- Listings outside Facebook Marketplace: other Danish second-hand sites are other skills of this plugin.
<!-- never:start -->
- Writing to Facebook in any way (buying, messaging, saving, offering, bidding, listing, view counters): the skill only reads Marketplace signed out. The CLI never sends `POST /*`; the user does it on the site.
- Writing to Facebook in any way (buying, messaging, saving, offering, bidding, listing, view counters): the skill only reads Marketplace signed out. The CLI never sends `PUT /*`; the user does it on the site.
- Writing to Facebook in any way (buying, messaging, saving, offering, bidding, listing, view counters): the skill only reads Marketplace signed out. The CLI never sends `PATCH /*`; the user does it on the site.
- Writing to Facebook in any way (buying, messaging, saving, offering, bidding, listing, view counters): the skill only reads Marketplace signed out. The CLI never sends `DELETE /*`; the user does it on the site.
- Buying or paying for a listing. The CLI never sends `/marketplace/checkout*`; the user does it on the site.
- Messaging a seller. The CLI never sends `/messages*`; the user does it on the site.
- Creating or editing a listing. The CLI never sends `/marketplace/create*`; the user does it on the site.
<!-- never:end -->
