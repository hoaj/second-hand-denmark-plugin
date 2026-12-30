---
name: guloggratis
description: "Use when the user wants to search second-hand listings on Gul og Gratis (guloggratis.dk), Denmark's classifieds site, by words, category, price, area, postcode, distance from an address or seller type (private sellers unless asked otherwise, listings in Denmark only), read one listing in full, or list its categories and areas. Read-only, no login."
---
<!-- version: 0.2.2 -->

# guloggratis

- `bin/guloggratis` (`bin/guloggratis.exe` on Windows) in this skill's folder is a CLI for https://api.guloggratis.dk; below, `guloggratis` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `guloggratis category list` | `[--parent <parent>]` a category id as this command prints it, e.g. sport-og-fritid; lists its children | The top categories with their listing counts, or the children of one category; ids are what `listing search --category` takes |
| `guloggratis listing search` | `[--query <query>]` free text, e.g. sofa (optional when --category is given)<br>`[--category <category>]` a category id as `category list` prints it, e.g. sport-og-fritid/cykling<br>`[--min-price <n>]` lowest price in whole kroner<br>`[--max-price <n>]` highest price in whole kroner; 0 finds only free items<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` page number, 1-based (default 1); the site shows at most 100 pages<br>`[--region <region>]` area ids as `region list` prints them, comma-separated: regions such as hovedstanden, koebnhavnogomegn, fyn, oestjylland, or towns such as koebenhavn, odense, aarhus (default: all of Denmark, Færøerne and Grønland)<br>`[--zipcode <zipcode>]` only listings in this postcode, e.g. 5000<br>`[--address <address>]` with --distance: a street address to measure from, e.g. "Kongensgade 1, 5000 Odense"<br>`[--distance <n>]` with --address: radius in whole km<br>`[--seller <private\|business\|all>]` private (default), business or all sellers | Search listings in Denmark (with Færøerne and Grønland) by words and/or category, with price, area, postcode, distance, seller type and sort; private sellers unless --seller says otherwise; 60 a page, paid placements and listings abroad left out |
| `guloggratis listing show` | `--id <id>` the listing's id (a UUID) as `listing search` prints it, or its link (www.guloggratis.dk/annonce/<id>/<slug>) | One listing: price, description, condition, place, date, pictures, category, whether it is sold, and its fields |
| `guloggratis region list` |  | Every area `listing search --region` takes: Denmark (and Færøerne and Grønland when they have listings), its regions and their towns, with listing counts; areas abroad are left out |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/guloggratis` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `guloggratis help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `guloggratis check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Anything about the seller: the CLI returns no seller name, phone, profile or rating, only whether the seller is private or a business. Contacting a seller, buying with SikkerHandel, bidding, favourites and saved searches are done on the site.
- Paid placements (promoted listings) and the site's partner shop offers: left out of search results.
- Listings abroad: search returns only listings the site places in Denmark, Færøerne or Grønland (its own country of each listing), and `--region` takes only those areas. A listing the site places nowhere is left out too: almost all of them are dealers' (about 21,000 business listings, a few dozen private ones), so `--seller business` or `all` finds fewer dealers than the site shows. With `--zipcode` or `--address` the site's search ignores the country, so the CLI looks up the search's listings the site places abroad and drops them (a listing it places nowhere can then come through, with the postcode asked for); `total` is then `null`, as how many were dropped from the whole result is unknown. The site's country tag alone is not enough (it tags a listing at 25358 Horst, Germany, Grønland, and one at 000003730 Saint-Jean-de-Losne, France, Danmark), so on every path a listing whose postcode can't be Danish (four digits 0800-9990, Grønland's 39xx included) or Faroese (three digits 100-970) is dropped as well, and `total` is then `null` too; one on another page is still counted in a page's `total`. A listing abroad with a postcode that looks Danish (a Norwegian one has four digits too) can't be told apart and comes through. `listing show` reads any id it is given.
- Business sellers by default: search returns private sellers unless `--seller business` or `--seller all` is passed.
- Listings outside Gul og Gratis: other Danish second-hand sites are other skills of this plugin.
- A radius search around a postcode or town: the site's address lookup takes only a street address, so `--distance` goes with `--address`; `--zipcode` alone finds listings in that one postcode.
- More than 60 listings at once: one page holds up to 60; ask for the next with `--page`.
- More than 6,000 listings for one search: the site shows at most 100 pages of 60, whatever `total` says; narrow the search with `--category`, `--region`, a price or `--sort` instead.
<!-- never:start -->
- Counting a view or a search: the CLI only reads. The CLI never sends `GraphQL RegisterListingView`; the user does it on the site.
- Counting a view or a search: the CLI only reads. The CLI never sends `GraphQL RegisterSearchView`; the user does it on the site.
- Counting a view or a search: the CLI only reads. The CLI never sends `GraphQL SearchListingView`; the user does it on the site.
- Counting a view or a search: the CLI only reads. The CLI never sends `GraphQL SearchPromotedListingEvent`; the user does it on the site.
- Counting a view or a search: the CLI only reads. The CLI never sends `GraphQL ListingSliderView`; the user does it on the site.
- Buying, paying or bidding. The CLI never sends `GraphQL BuyNowCreateTransaction`; the user does it on the site.
- Buying, paying or bidding. The CLI never sends `GraphQL CreateTransactionFromListing`; the user does it on the site.
- Buying, paying or bidding. The CLI never sends `GraphQL TransactionBuyNow`; the user does it on the site.
- Buying, paying or bidding. The CLI never sends `GraphQL PlaceAuctionBid`; the user does it on the site.
- Buying, paying or bidding. The CLI never sends `GraphQL SendBid`; the user does it on the site.
- Messaging or contacting a seller. The CLI never sends `GraphQL SendMessage`; the user does it on the site.
- Messaging or contacting a seller. The CLI never sends `GraphQL ListingConversationCreateNew`; the user does it on the site.
- Messaging or contacting a seller. The CLI never sends `GraphQL ContactBusiness`; the user does it on the site.
- Messaging or contacting a seller. The CLI never sends `GraphQL MessageListingBusinessOwner`; the user does it on the site.
- Saving a favourite listing or search. The CLI never sends `GraphQL SetUserFavoriteListing`; the user does it on the site.
- Saving a favourite listing or search. The CLI never sends `GraphQL CreateFavoriteSearch`; the user does it on the site.
- Creating, editing or deleting a listing. The CLI never sends `GraphQL InitializeListing`; the user does it on the site.
- Creating, editing or deleting a listing. The CLI never sends `GraphQL PublishListing`; the user does it on the site.
- Creating, editing or deleting a listing. The CLI never sends `GraphQL DeleteListings`; the user does it on the site.
- Sending a tracking event: the CLI only reads. The CLI never sends `POST /event*`; the user does it on the site.
- Changing anything on the site: the CLI only reads. The CLI never sends `PUT /*`; the user does it on the site.
- Changing anything on the site: the CLI only reads. The CLI never sends `PATCH /*`; the user does it on the site.
- Deleting anything on the site: the CLI only reads. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
