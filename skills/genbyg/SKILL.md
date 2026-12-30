---
name: genbyg
description: "Use when the user wants used or reclaimed building materials from Genbyg (genbyg.dk), the Kastrup webshop for doors, windows, bricks, timber, floors, sanitaryware, lamps and door handles from demolition: search its stock by words or category with width, height and thickness in cm, sort by newest or price, read one listing with its specifications, images and stock, or list its categories. Read-only, no login."
---
<!-- version: 0.1.0 -->

# genbyg

- `bin/genbyg` (`bin/genbyg.exe` on Windows) in this skill's folder is a CLI for https://genbyg.dk; below, `genbyg` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `genbyg category list` | `[--parent <parent>]` a category id from `category list` (doere-vinduer/brugte-doere): list its children | Genbyg's categories: the top level, or the children of --parent. The ids are what `listing search --category` takes |
| `genbyg listing search` | `[--query <query>]` free text, or a product number (Varenr.); needed unless --category is given<br>`[--category <category>]` a leaf category id from `category list` (doere-vinduer/brugte-doere/dobbeltdoere)<br>`[--min-price <n>]` lowest price in DKK; applied to the page's listings, the site has no price filter<br>`[--max-price <n>]` highest price in DKK; applied to the page's listings, the site has no price filter<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` page number, from 1: 24 listings a page for a text search, 12 for a category<br>`[--width <n>]` width in cm; the site matches about ±10 cm<br>`[--height <n>]` height in cm; the site matches about ±10 cm<br>`[--thickness <n>]` thickness in cm; the site matches about ±10 cm | Search Genbyg's reclaimed building materials by text or category, with size filters. Price limits apply within the page, and a price sort without --category sorts the page |
| `genbyg listing show` | `--id <id>` the product number (Varenr.) or the listing's URL, as `listing search` prints them | One Genbyg listing with its description, specifications (sizes and more), images and stock |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/genbyg` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `genbyg help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `genbyg check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Private second-hand sellers or anything but building materials and interior details: Genbyg is one business selling its own stock from one warehouse (Amager, Kastrup), delivered by freight or picked up. Every listing is `sellerType: "business"` with `location` "Kastrup" in a search.
- Filtering by price on the site: it has none. `--min-price`/`--max-price` keep only the page's listings in range, so a page may hold fewer than 24 (or 12), and `total` is then null. A price sort without `--category` only sorts the page's listings; inside a category the site sorts by price itself.
- Listing dates or a listing's condition in a search: the cards show neither (`publishedAt` is always null; `listing show` gives the condition, used or new). `--sort newest` is the site's own order.
- Browsing a category with subcategories: only a leaf category (one `category list --parent` shows no children for) has a list. A few leaves are guide pages (a workshop service, a buying guide) with no list: `listing search` ends those with exit 2. `category list` counts are units in stock, shown for some levels only. A category's `total` is null: the site's own count is higher than the listings it serves.
- Exact sizes: the site matches `--width`, `--height` and `--thickness` within about 10 cm.
- Making an offer on a "Gi' et bud" item, reserving, buying or e-mail alerts (varedetektiv): the user does those on the site.
<!-- never:start -->
- Signing in: the plugin reads the public shop only. The CLI never sends `POST /rest/login`; the user does it on the site.
- Asking for a new password. The CLI never sends `POST /rest/forgotlogin`; the user does it on the site.
- Signing up for the newsletter. The CLI never sends `POST /rest/newsletter/*`; the user does it on the site.
- The basket, reserving items and checking out: the user always buys and pays on the site. The CLI never sends `/din-kurv*`; the user does it on the site.
- Checking out and paying: the user always buys and pays on the site. The CLI never sends `/checkout*`; the user does it on the site.
- Making an offer (Gi' et bud): the user bids on the site. The CLI never sends `POST /rest/*bud*`; the user does it on the site.
- Making an offer (Gi' et bud): the user bids on the site. The CLI never sends `POST /rest/*bid*`; the user does it on the site.
- Creating a product agent (a search alert by e-mail). The CLI never sends `POST /rest/*agent*`; the user does it on the site.
- Resetting a category filter kept in a PHP session: the CLI keeps no session. The CLI never sends `/*/filter/reset`; the user does it on the site.
<!-- never:end -->
