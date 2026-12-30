---
name: facebook-marketplace
description: "Use when the user wants to search second-hand listings on Facebook Marketplace (facebook.com/marketplace) near a Danish city, by words, category, price, radius, condition and age, read one listing in full (price, description, condition, photos, place, sold or not), or list its categories and the Danish cities it searches from. Read-only, signed out, at most 24 results a search."
---
<!-- version: 0.1.0 -->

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
| `facebook-marketplace listing search` | `[--query <query>]` free text (optional when --category is given)<br>`[--category <category>]` a category id as `category list` prints it (furniture, bicycles, electronics)<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page; signed out Facebook shows only page 1<br>`[--location <location>]` the city the search is centred on: a name from `location list` (default København) or a Facebook city-page id<br>`[--radius <n>]` search radius in km around --location (Facebook's default 65); Facebook does not hold to it strictly<br>`[--condition <new\|used-like-new\|used-good\|used-fair>]` new, used-like-new, used-good or used-fair<br>`[--days-since-listed <n>]` only listings from the last n days | Search Facebook Marketplace near a Danish city by text, category, price, radius, condition and age; signed out it shows the first 24 results only (no page 2) |
| `facebook-marketplace listing show` | `--id <id>` a listing id or its URL, as `listing search` prints them | One Marketplace listing: price, description, condition, photos, place, category, sold or not (no seller data) |
| `facebook-marketplace location list` |  | The Danish cities `listing search --location` takes (a built-in table of Facebook city-page ids) |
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

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- More than 24 results: signed out, Facebook shows only the first 24 of a search and no page 2 (`--page 2` exits 2, `hasMore` is always false and `total` null). Narrow the search instead: another `--location`, a smaller `--radius`, a price band, `--sort newest` or `--days-since-listed`. All of Denmark takes one search per city in `location list`.
- Anything about the seller: the CLI returns no seller name, profile, picture, rating or contact. Search results also cannot tell private sellers from businesses (`sellerType` is always null), and their `condition` is always null (`listing show` has it).
- Cities outside `location list` (Bornholm has none: search from København with a wide `--radius`), and places outside Denmark (exit 2).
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
