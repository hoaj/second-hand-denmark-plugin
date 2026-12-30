---
name: dab
description: "Use when the user wants to search lots in Auktionshuset dab's online auctions (auktionshuset.dk: bankruptcy, surplus and closing-down sales of white goods, bikes, furniture, tools, cars and more, all over Denmark) by words, category, current bid, region, open or closed, or end time, read one lot in full (bid, total with VAT and buyer's fee, description, pictures, end time, auction address, viewing and pickup times, shipping), or list its categories. Read-only, no login."
---
<!-- version: 0.2.0 -->

# dab

- `bin/dab` (`bin/dab.exe` on Windows) in this skill's folder is a CLI for https://www.auktionshuset.dk; below, `dab` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `dab category list` | `[--parent <parent>]` a category id as this command prints it, e.g. sport-fritid-1; the site's categories have no children, so this lists none | The site's 25 categories with their open lot counts; ids are what `listing search --category` takes. The categories have no children |
| `dab listing search` | `[--query <query>]` words in the lot's title, e.g. cykel (optional when --category is given)<br>`[--category <category>]` a category id as `category list` prints it, e.g. sport-fritid-1<br>`[--min-price <n>]` lowest current bid in whole kroner; the site has no price filter, so this filters the lots of the page read<br>`[--max-price <n>]` highest current bid in whole kroner; filters the page read, lots without a bid pass<br>`[--sort <relevance\|newest\|ending-soon\|price-asc\|price-desc>]` relevance (default), newest (latest end first), ending-soon, or price-asc/price-desc, which order only the lots of the page read: the site has no price order<br>`[--page <n>]` page number, 1-based (default 1); without --category, page n holds page n of each of the up to 3 auctions searched<br>`[--region <nordjylland\|midtjylland\|soenderjylland\|sjaelland>]` with --category: only auctions in nordjylland, midtjylland, soenderjylland or sjaelland<br>`[--status <open\|closed\|all>]` open lots (default), closed ones, or all | Search lots in Auktionshuset dab's online auctions by a word and/or category, with price, region, status and sort; 48 a page with --category, else up to 48 a page from each of the first 3 auctions that hold matching lots |
| `dab listing show` | `--id <id>` the lot's id as `listing search` prints it (10 letters and digits), or its link on www.auktionshuset.dk | One lot: current bid, total with VAT and buyer's fee, description, pictures, end time, auction address, viewing and pickup times, shipping |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/dab` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `dab help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `dab check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site: its terms forbid automated copying or monitoring, so keep to the few requests a question needs.
- Bidding, buying, paying, favourites, or a bidder's own bids and invoices: the user does those on the site, signed in.
- Bid history and live bids: a bid is a snapshot from when the page was read, and bids move until the lot ends (end times stagger by lot).
- Prices: `priceDKK` is the current highest bid, without VAT and the buyer's fee (null with no bid yet); `totalDKK` adds both. The site has no price filter or price order, so `--min-price`, `--max-price` and `--sort price-*` work on the page read only.
- A site-wide word search: robots.txt keeps the CLI off the site's own lot search, so `--query` without `--category` reads the search box's suggestions and searches inside at most 3 auctions they point to (one page, no `total`). Add `--category` for a full, paged search. Words match lot titles, not descriptions.
- A location in search results (it is null there): lots are collected at the auction's address (`listing show` gives it, with the pickup slot); most auctions do not ship, and `shipping` is true only for auctions marked "fragt muligt".
- Condition, publish date and category of a lot: the site does not show them on a lot, so they are null.
<!-- never:start -->
- Bidding, buying, paying, saving favourites or sending the contact and newsletter forms: the CLI only reads. The CLI never sends `POST /*`; the user does it on the site.
- Changing anything on the site: the CLI only reads. The CLI never sends `PUT /*`; the user does it on the site.
- Changing anything on the site: the CLI only reads. The CLI never sends `PATCH /*`; the user does it on the site.
- Deleting anything on the site: the CLI only reads. The CLI never sends `DELETE /*`; the user does it on the site.
- Signing in, or a bidder's own pages (bids, favourites, invoices): the CLI reads public pages only. The CLI never sends `/user/*`; the user does it on the site.
<!-- never:end -->
