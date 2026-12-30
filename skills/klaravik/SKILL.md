---
name: klaravik
description: "Use when the user wants to search Klaravik (klaravik.dk), the Danish online auction house for used machines, tools and vehicles (construction, farming, forestry, lifts, cars and trucks, workshop gear and Torvet's mixed lots), by words, category, region, reserve status and current bid, look up recently sold auctions and what they went for, read one auction in full (specs, condition, place, VAT, reserve, end time), or list its categories with counts. Read-only, no login."
---
<!-- version: 0.2.0 -->

# klaravik

- `bin/klaravik` (`bin/klaravik.exe` on Windows) in this skill's folder is a CLI for https://www.klaravik.dk; below, `klaravik` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `klaravik category list` | `[--parent <parent>]` a category id as this command prints it (entreprenor); lists its children | Klaravik's top categories with their open-auction counts, or the children of one category; ids are what `listing search --category` takes |
| `klaravik listing search` | `[--query <query>]` free text (optional: without --query and --category it lists every open auction)<br>`[--category <category>]` a category id as `category list` prints it (entreprenor, entreprenor/gravemaskiner)<br>`[--min-price <n>]` lowest current bid in whole kroner; Klaravik cannot filter by price, so this filters the page's own results (total is then null)<br>`[--max-price <n>]` highest current bid in whole kroner; filters the page's own results, like --min-price<br>`[--sort <relevance\|newest\|price-asc\|price-desc\|ending-soon>]` relevance (Klaravik's default order: highest bid first), newest, price-asc, price-desc or ending-soon<br>`[--page <n>]` 1-based page number<br>`[--region <hovedstaden\|sjaelland\|syddanmark\|midtjylland\|nordjylland>]` only auctions located in this Danish region (open auctions only)<br>`[--reserve <none\|reached>]` none: auctions without a reserve price; reached: the reserve price is reached (open auctions only)<br>`[--sold]` search the recently ended, sold auctions instead of the open ones | Search Klaravik's open auctions (or, with --sold, the recently sold ones) by text, category, region, reserve and current bid; 60 a page |
| `klaravik listing show` | `--id <id>` the auction's id or its klaravik.dk URL, as `listing search` lists them | One auction: title, current bid, description, condition, place, start and end, images, category, specs, VAT, reserve and whether it is sold |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/klaravik` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `klaravik help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `klaravik check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Bidding, buying, paying or picking up: the user does that on klaravik.dk with their own account. Prices are the current leading bid (0 with no bids yet) and change live until the auction ends; auctions extend by 3 minutes on late bids.
- Klaravik's Swedish, Norwegian and Finnish sites (klaravik.se and the others): this skill covers auctions on klaravik.dk only, which are located in Denmark.
- Who sells or who bids: the seller's name and contact come only to the winning buyer after payment, and the bid history is never read; `listing show` gives only the seller's line of business.
- Sold auctions further back than Klaravik's own short recent list (`--sold`), and price filtering by the site: `--min-price`/`--max-price` only filter the 60 results of the page asked for.
<!-- never:start -->
- Placing a bid: every bid on Klaravik is binding, and bidding is the user's own, on klaravik.dk. The CLI never sends `POST /api/bid*`; the user does it on the site.
- Favouriting an auction or saving a search is the user's own, on klaravik.dk. The CLI never sends `/api/buyer/*`; the user does it on the site.
- The buyer's own pages (purchases, payments, saved searches) need the user's account. The CLI never sends `/buyer/*`; the user does it on the site.
- Signing in: this plugin reads public pages only. The CLI never sends `/login*`; the user does it on the site.
- Creating an account is the user's own, on klaravik.dk. The CLI never sends `/register*`; the user does it on the site.
- Sending a wanted-item request is the user's own, on klaravik.dk. The CLI never sends `/efterlysning*`; the user does it on the site.
- Every write (bidding, paying, favouriting, selling, messages) is the user's own, on klaravik.dk. The CLI never sends `POST /*`; the user does it on the site.
- Every write is the user's own, on klaravik.dk. The CLI never sends `PUT /*`; the user does it on the site.
- Every write is the user's own, on klaravik.dk. The CLI never sends `PATCH /*`; the user does it on the site.
- Every write is the user's own, on klaravik.dk. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
