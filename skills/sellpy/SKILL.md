---
name: sellpy
description: "Use when the user wants to find second-hand clothes, shoes, home goods, toys, books or beauty products on Sellpy (sellpy.dk), the Danish online second-hand shop: search listings by text, category, price, brand, size, colour, condition or segment, sorted by relevance, newest or price; show one listing with its photos, measurements and price drop; or list Sellpy's category tree with item counts."
---
<!-- version: 0.2.0 -->

# sellpy

- `bin/sellpy` (`bin/sellpy.exe` on Windows) in this skill's folder is a CLI for Sellpy (sellpy.dk), read through the hosted Algolia search its own pages ask (https://3lxsu2dn7t-dsn.algolia.net); below, `sellpy` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `sellpy category list` | `[--parent <parent>]` a category id (its path, Kvinder > Tøj) whose children to list; the top level when left out | Sellpy's categories with live item counts: the top level (Kvinder, Mænd, Børn, Ting, Skønhed), or one category's children |
| `sellpy listing search` | `[--query <query>]` free text (optional when --category is given); broad, since Sellpy matches generated keywords too: narrow with --category<br>`[--category <category>]` a category path as `category list` prints it in id (Kvinder > Tøj > Jakker & Overtøj)<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page; Sellpy's search stops at page 60<br>`[--brand <brand>]` brand, as Sellpy spells it (Tommy Hilfiger, IKEA); any case<br>`[--size <size>]` size code: WMN-INT-M, MEN-INT-L, WMN-EU-38, SHOES-EU-39, CHILD-CM-104, ONE SIZE<br>`[--color <color>]` colour in Danish (Sort, Hvid, Blå, Grøn)<br>`[--condition <new\|very-good\|good\|acceptable\|poor>]` new (Nyt), very-good (Meget god), good (God), acceptable (Acceptabelt) or poor (Dårlig)<br>`[--segment <women\|men\|children\|unisex\|things>]` women, men, children, unisex or things (home, media, toys) | Search Sellpy's Danish second-hand shop by text, category, price, brand, size, colour, condition and segment; 40 listings a page |
| `sellpy listing show` | `--id <id>` item id, as `listing search` prints it, or its https://www.sellpy.dk/item/<id> URL | One Sellpy listing: price, condition, all photos, category, brand, size, measurements and whether it is sold |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/sellpy` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `sellpy help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `sellpy check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Buying, reserving, adding to the cart, favouriting, or selling an item through Sellpy (sending a bag): the user does those on sellpy.dk. Sellpy has no bids and no messages to sellers.
- Anything about sellers: the CLI never returns who sold an item. Sellpy sells everything itself from its warehouse, so `location` is always null, `shipping` always true, and `sellerType` is `business` (`private` only for the few peer-to-peer items).
- Sellpy's other markets (sellpy.se, .de, .fi and more): this skill reads the Danish shop and its DKK prices only.
- Going deeper than 60 pages (2400 hits) into one search: Sellpy's search stops there, so narrow with `--category` and the other filters instead. Free text alone is very broad, because Sellpy also matches generated keywords.
- Pick-up in person, other second-hand shops or private classifieds: use the plugin's other skills (DBA, GulogGratis, Facebook Marketplace and so on).
<!-- never:start -->
- Creating or replacing a listing (a write to Sellpy's search index). The CLI never sends `PUT /*`; the user does it on the site.
- Editing a listing. The CLI never sends `PATCH /*`; the user does it on the site.
- Deleting a listing. The CLI never sends `DELETE /*`; the user does it on the site.
- Creating or editing listings in bulk. The CLI never sends `POST /1/indexes/*/batch`; the user does it on the site.
- Editing a listing. The CLI never sends `POST /1/indexes/*/partial`; the user does it on the site.
- Deleting every listing. The CLI never sends `POST /1/indexes/*/clear`; the user does it on the site.
- Deleting listings. The CLI never sends `POST /1/indexes/*/deleteByQuery`; the user does it on the site.
- Copying or moving Sellpy's search index. The CLI never sends `POST /1/indexes/*/operation`; the user does it on the site.
- Creating search keys. The CLI never sends `POST /1/keys*`; the user does it on the site.
- Recording clicks, item views or purchases (view counters that feed Sellpy's ranking). The CLI never sends `POST /1/events*`; the user does it on the site.
- Checking out and paying: the user always buys and pays. The CLI never sends `/checkout*`; the user does it on the site.
- Paying. The CLI never sends `/payment/*`; the user does it on the site.
- Placing or changing an order. The CLI never sends `/order/*`; the user does it on the site.
- Adding to the cart or favouriting a listing. The CLI never sends `/my-shopping/*`; the user does it on the site.
- Counting an item view. The CLI never sends `GraphQL registerItemViewMutation`; the user does it on the site.
- Creating an anonymous Sellpy account. The CLI never sends `GraphQL optionalAnonymousSignup`; the user does it on the site.
<!-- never:end -->
