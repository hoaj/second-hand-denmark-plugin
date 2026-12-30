---
name: vinted
description: "Use when the user wants to search second-hand clothes, shoes, kids' things, books, home and electronics on Vinted (vinted.dk) by words, category, price, condition and brand, read one Vinted listing in full, or list Vinted's categories. Only listings from sellers in Denmark, private sellers by default. Read-only, no login."
---
<!-- version: 0.2.2 -->

# vinted

- `bin/vinted` (`bin/vinted.exe` on Windows) in this skill's folder is a CLI for https://www.vinted.dk; below, `vinted` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `vinted category list` | `[--parent <parent>]` a category id as this command prints it, to list its children | Vinted's categories with rough listing counts: the top level, or one category's children with --parent |
| `vinted listing search` | `[--query <query>]` free text (optional when --category is given)<br>`[--category <category>]` a category id as `category list` prints it (1918 is Bolig)<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page; Vinted stops at page 80<br>`[--condition <new-with-tags\|new\|very-good\|good\|satisfactory>]` new-with-tags, new (without tags), very-good, good or satisfactory<br>`[--brand <brand>]` a brand's name (as Vinted spells it, any case: Zara, H&M) or its Vinted brand id<br>`[--seller <private\|business\|all>]` private (default), business (Vinted Pro) or all | Search Vinted (vinted.dk) by text, category, price, condition, brand and seller type, sellers in Denmark only; up to 12 listings a page |
| `vinted listing show` | `--id <id>` the listing's id or its Vinted URL, as `listing search` lists them | One Vinted listing from a seller in Denmark: title, price in kroner, description, condition, images, category, attributes and whether it is sold |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/vinted` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `vinted help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5, message has `HTTP 429` | network | Vinted refuses for about a minute after about 15 listing pages (paging or `listing show` right after a search). Wait about 60 s, then run the same command once more; if it fails again, tell the user the site isn't responding, and stop |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `vinted check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Anything about the seller: the CLI returns no seller name, login, profile or rating, only whether the seller is private or a business (Vinted Pro). `listing search` returns private sellers unless `--seller business` or `--seller all` is given. Buying, making an offer, messaging a seller and favourites are done on the site.
- Listings from sellers outside Denmark: Vinted's Danish site mixes in other countries' listings (Poland, Sweden, Finland...), most of them in many searches, and has no country filter. The CLI leaves them out: a listing counts as Danish when its own page prices it in kroner, as Vinted prices every listing in its seller's currency. `listing show` refuses a listing from abroad (exit 2). A Danish listing priced with øre (49,95 kr.) is left out too.
- Finding listings near the user: no place is known beyond Denmark, so `location` is always null, and so is `shipping` (most listings ship, some are pick-up only, and the search does not say which).
- Many listings a page, or paging fast: each search page looks at 12 of Vinted's listings and opens the page of every one that may be Danish to check, so a page holds 0 to 12 listings (few for clothes, where most are foreign) and `hasMore` says whether Vinted has more. `total` is always null (Vinted's count includes other countries). Vinted answers about 15 listing pages in a burst, then refuses for about a minute, so the next page right after one is often refused. A search checks the listings one at a time, 1 to 2 s apart so they do not come as one burst, so a page takes up to about 20 s more than the search itself (12 checks); when Vinted refuses partway, it keeps the ones already checked and says on stderr how many were not checked (left out, never let through); wait about a minute and run the same page again for those. Refused before any listing was kept, it fails with HTTP 429 (see When it fails). Vinted stops at page 80.
- When a listing was published: `publishedAt` is always null. Search results carry no date, and `listing show` has only the site's relative upload time, as the attribute "Uploadet" ("3 min siden").
- Exact category counts: `category list`'s counts are Vinted's rough facet counts, other countries' listings included (a child may count more than its parent; null where Vinted says 0). A leaf category and an unknown id both list no children.
- Size, colour and material filters, and brands Vinted does not offer for the search's words or category (`--brand` by name matches only those; pass a Vinted brand id otherwise).
- Listings outside Vinted: other Danish second-hand sites are other skills of this plugin.
<!-- never:start -->
- Buying or paying is the user's own, on vinted.dk. The CLI never sends `/checkout*`; the user does it on the site.
- Buying, paying or making an offer is the user's own, on vinted.dk. The CLI never sends `/transaction*`; the user does it on the site.
- Messaging a seller is the user's own, on vinted.dk. The CLI never sends `/inbox*`; the user does it on the site.
- Members' profiles hold personal data, which this plugin never reads. The CLI never sends `/member/*`; the user does it on the site.
- Creating or editing a listing is the user's own, on vinted.dk. The CLI never sends `/items/new*`; the user does it on the site.
- Every write (buying, offers, messaging, favouriting, listing, tracking and view counters) is the user's own, on vinted.dk. The CLI never sends `POST /*`; the user does it on the site.
- Every write is the user's own, on vinted.dk. The CLI never sends `PUT /*`; the user does it on the site.
- Every write is the user's own, on vinted.dk. The CLI never sends `PATCH /*`; the user does it on the site.
- Every write is the user's own, on vinted.dk. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
