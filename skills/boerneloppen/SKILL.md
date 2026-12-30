---
name: boerneloppen
description: "Use when the user wants to find used children's things (clothes, shoes, toys, prams, bikes) in Børneloppen's webshop (boerneloppen.dk), the stand-rental flea market chain with 16 stores: search listings by text, category, store, clothing size and price, show one listing (price, description, store, images, size, the stand's expiry), or list the webshop's categories and subcategories."
---
<!-- version: 0.2.1 -->

# boerneloppen

- `bin/boerneloppen` (`bin/boerneloppen.exe` on Windows) in this skill's folder is a CLI for https://www.boerneloppen.dk; below, `boerneloppen` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `boerneloppen category list` | `[--parent <parent>]` a category id from this list (toj); its subcategories are listed | The webshop's categories: the top ones, or with --parent a category's subcategories (ids for `listing search --category`) |
| `boerneloppen listing search` | `[--query <query>]` free text, matched against the item's name (optional when --category or --store is given)<br>`[--category <category>]` a category id as `category list` prints it: toj, or toj/flyverdragter<br>`[--min-price <n>]` lowest price in whole kroner; the site has no price filter, so this filters each page of 20 and a page may hold fewer<br>`[--max-price <n>]` highest price in whole kroner; filters each page of 20, as --min-price<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc; the site has no newest order, so newest gives its default order<br>`[--page <n>]` 1-based page of 20<br>`[--store <store>]` one store, by town: Aalborg, Aarhus, Amager, Helsingør, Herning, Holbæk, Horsens, Kolding, Lyngby, Næstved, Odense, Randers, Slagelse, Valby, Vallensbæk, Vanløse<br>`[--size <size>]` a clothing size, with a clothing subcategory such as --category toj/flyverdragter: 44, 50, 56, 62, 68, 74, 80, 86, 92, 98, 104, 110, 116, 122, 128, 134, 140, 146, 152, 158, 164, 170, 176, Prematur, XS, S, M, Onesize | Search Børneloppen's webshop (all 16 stores): 20 listings a page with price, store, image and URL |
| `boerneloppen listing show` | `--id <id>` the listing's id or its boerneloppen.dk URL, as `listing search` lists them | One webshop listing: title, price, description, condition, store, images, category, size and the stand's expiry |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/boerneloppen` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `boerneloppen help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `boerneloppen check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Who sells an item: the items belong to private stand renters, and the CLI never shows a seller or stand; `location` is the store's town only.
- Items only on a store's shelves and not in the webshop, Børneloppen's own stand booking, and Mit Børneloppen accounts.
- Newest-first order and when an item was listed: the site has neither (`publishedAt` is always null; `--sort newest` gives the site's default order). It has no price filter either: `--min-price`/`--max-price` filter each page of 20, so a page may hold fewer.
- A total count: `total` is always null; page on while `hasMore` is true. Items sell or leave with their stand within days, so an id from an old search may be gone (`listing show` then exits 2).
<!-- never:start -->
- Putting an item in the cart: buying is the user's own step on the site. The CLI never sends `POST /webshop/add-to-cart.json`; the user does it on the site.
- Changing the cart. The CLI never sends `POST /webshop/remove-from-cart.json`; the user does it on the site.
- Checking out or paying for an order: the user always pays. The CLI never sends `/webshop/checkout*`; the user does it on the site.
- Saving an item as a favourite. The CLI never sends `POST /favoritter/*`; the user does it on the site.
- Signing in to, or changing, a Mit Børneloppen account. The CLI never sends `POST /users/*`; the user does it on the site.
- Booking, moving or cancelling a stand, or registering items for sale. The CLI never sends `POST /*booking*`; the user does it on the site.
- Sending any form on the site (newsletter, contact, messages to a store). The CLI never sends `POST /*`; the user does it on the site.
- Changing anything on the site. The CLI never sends `PUT /*`; the user does it on the site.
- Changing anything on the site. The CLI never sends `PATCH /*`; the user does it on the site.
- Deleting anything on the site. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
