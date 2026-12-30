---
name: rodekors-genbrug
description: "Use when the user wants to find second-hand items in Røde Kors Genbrug's national webshop (rodekorsgenbrug.dk, the Danish Red Cross charity shops online): search listings by text, category, price, condition, shop and delivery, sorted by relevance, newest or price; show one listing with its description, condition, shop and pictures; or list the webshop's categories."
---
<!-- version: 0.2.0 -->

# rodekors-genbrug

- `bin/rodekors-genbrug` (`bin/rodekors-genbrug.exe` on Windows) in this skill's folder is a CLI for https://rodekorsgenbrug.dk; below, `rodekors-genbrug` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `rodekors-genbrug category list` | `[--parent <parent>]` a category id: its children (the site's categories are flat, so none have any) | The webshop's categories (Shopify collections: product types, themes and one per Red Cross shop), with in-stock counts for the largest |
| `rodekors-genbrug listing search` | `[--query <query>]` free text (optional when --category is given); the site's matching is fuzzy<br>`[--category <category>]` a category id as `category list` prints it (294970327214 is Sofaer)<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page of 24<br>`[--condition <new\|like-new\|good\|worn>]` new (Aldrig brugt), like-new (Næsten som ny), good (Lettere brugt, God men brugt) or worn (Med brugstegn eller skønhedsfejl)<br>`[--shop <shop>]` only one Red Cross shop, exactly as `location` prints it, e.g. "Røde Kors Kolding (621)"<br>`[--shipping]` only items that can be delivered (leaves out Click & Collect only) | Search Røde Kors Genbrug's webshop by text, category, price, condition, shop and delivery; 24 items a page, in-stock only |
| `rodekors-genbrug listing show` | `--id <id>` a listing id or URL, as `listing search` prints it (a product handle works too) | One listing in stock: description, condition, shop, delivery, size, colour and pictures |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/rodekors-genbrug` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `rodekors-genbrug help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `rodekors-genbrug check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Buying, the basket, Click & Collect bookings, favourites and the user's account: done on rodekorsgenbrug.dk.
- Items in the Red Cross shops' own shelves that are not in the webshop, and sold items: the search lists only webshop items in stock, and `listing show` answers a sold item as unknown (exit 2).
- Seller details: every item is sold by a Red Cross shop (`sellerType` is always business); `location` is that shop's name, town and number, not an address.
- Exact matching: the site's search is fuzzy ("sofa" can also find "soda"), and `total` is the site's estimate.
- A category tree: the categories are flat Shopify collections (product types, themes and one per shop), so `--parent` never has children, and counts are given only for the 100 largest.
<!-- never:start -->
- Tracking page views, clicks and sales in Clerk, which would count the CLI as a shop visitor. The CLI never sends `/v2/log/*`; the user does it on the site.
- The basket is the user's own, on rodekorsgenbrug.dk. The CLI never sends `/cart*`; the user does it on the site.
- Buying or paying is the user's own, on rodekorsgenbrug.dk. The CLI never sends `/checkout*`; the user does it on the site.
- Buying or paying is the user's own, on rodekorsgenbrug.dk. The CLI never sends `/checkouts/*`; the user does it on the site.
- The user's account holds personal data, which this plugin never reads. The CLI never sends `/account*`; the user does it on the site.
- Every write (buying, the basket, favourites, tracking) is the user's own, on rodekorsgenbrug.dk. The CLI never sends `POST /*`; the user does it on the site.
- Every write is the user's own, on rodekorsgenbrug.dk. The CLI never sends `PUT /*`; the user does it on the site.
- Every write is the user's own, on rodekorsgenbrug.dk. The CLI never sends `PATCH /*`; the user does it on the site.
- Every write is the user's own, on rodekorsgenbrug.dk. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
