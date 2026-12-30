---
name: second-hand-denmark
description: "Use when the user wants to find a used item across Danish second-hand sites at once (DBA, Gul og Gratis, Facebook Marketplace, Vinted, Sellpy, Røde Kors Genbrug, Børneloppen, Genbyg, Auktionshuset dab, Klaravik), by one shared Danish category, words, price and city, sorted by newest or price, or wants one listing from any of them in full. Read-only, no login."
---
<!-- version: 0.1.0 -->

# second-hand-denmark

- `bin/second-hand-denmark` (`bin/second-hand-denmark.exe` on Windows) in this skill's folder searches all the plugin's site skills at once; below, `shd` means that path. Every command prints one JSON document on stdout. A failure prints `{"error": {"kind", "message"}}` on stderr.
- It runs each site skill's own CLI (`../<site>/bin/<site>`) and fetches a missing one with that skill's `install.sh` on first use. Each is a download of up to about 100 MB, so the first search fetches all ten and can take several minutes; `--sites` fetches only the sites named. `shd sites` shows which are installed.
- The site skills stay usable on their own: use one directly for a site's own filters (DBA's condition and listing type, Vinted's brand, Sellpy's size, Klaravik's sold auctions) or for more pages of one site.

## Commands

| Command | Flags | Does |
|---|---|---|
| `shd categories` | | The shared categories: `key`, Danish `name`, and each site's own category id (`null`: not on that site, `"*"`: the whole site, searched with `--query` only) |
| `shd search` | `[--category <key>]` a key from `categories`<br>`[--query <text>]` free text; one of the two is needed<br>`[--min-price <kr>]` `[--max-price <kr>]` whole kroner<br>`[--sort relevance\|newest\|price-asc\|price-desc]` default relevance<br>`[--sites dba,vinted,...]` only these sites<br>`[--location <city>]` one of Facebook's 21 cities (København, Frederiksberg, Roskilde, Køge, Hillerød, Holbæk, Kalundborg, Slagelse, Næstved, Odense, Svendborg, Sønderborg, Kolding, Vejle, Esbjerg, Horsens, Aarhus, Silkeborg, Herning, Randers, Aalborg)<br>`[--page <n>]` passed to every site | Every site in scope at once, each with its own category id; the listings merged |
| `shd show` | `--site <skill>` `--id <id or url>` from a search listing | One listing in full: description, condition, images, category, attributes, sold |
| `shd sites` | | Each site skill: what it covers and its limits, its version, whether its binary is installed |
| `shd check` | | Asks every site whether each mapped category id still exists |

Also `help` and `version`.

## How to use

1. Run `shd categories` and pick the key that fits the user's item (`moebler`, `cykler`, `toej-dame`, `elektronik`, `byggematerialer`, ...). With no key that fits, search with `--query` alone.
2. Run `shd search --category <key>`, with `--query` for the item itself (a category alone lists everything in it). Add `--max-price`, `--sort newest` or `--location Aarhus` when the user asks.
3. Read `sites[]` before answering: `ok` sites gave `count` listings (of `total` when the site says), `skipped` ones had no category for the key (`reason`), `failed` ones give the site's own exit code and message. Tell the user which sites were searched and which were not.
4. For one listing in full, run `shd show --site <listing's site> --id <listing's url>`.

Output: `{ query, category, sort, sites: [{ site, status, reason, total, count, exitCode }], listings: [{ site, id, url, title, priceDKK, location, publishedAt, imageUrl, condition, sellerType, shipping }] }`.

Sorting: `relevance` takes each site's results in turn in the site's own order; `newest` sorts by `publishedAt` and `price-asc`/`price-desc` by `priceDKK`, with listings that have none last (Vinted, Genbyg, Børneloppen and dab give no date). Each site returns one page (20 to 60 listings), so a search shows the top of each site, not all matches.

`--location` narrows Facebook (its city), DBA (the city's region) and Gul og Gratis (the city's area). The other sites search all of Denmark, and say so in their `reason`; Genbyg and Sellpy ship everything.

## What each site covers

Run `shd sites` for the full notes. In short:

- **dba**: DBA's Markedspladsen, the largest; private and business sellers, given-away and wanted items too. No cars, boats or property.
- **guloggratis**: Gul og Gratis, all categories, private and business.
- **facebook-marketplace**: read signed out; at most 24 results around one city, one page. Facebook shows a sign-in wall to an address that asks often, so search it sparingly (`--sites` without it for repeated searches).
- **vinted**: clothes, kids' things, books, home, electronics; mixes in listings from other countries (Poland, Sweden), prices converted to DKK. No furniture.
- **sellpy**: one business reseller, mostly clothes, ships everything.
- **rodekors-genbrug**: Red Cross charity shops' webshop; furniture is mostly collected at the shop.
- **boerneloppen**: children's goods only, from 16 stores; items sell within days.
- **genbyg**: one business seller of reclaimed building materials in Kastrup.
- **dab** and **klaravik**: auctions (businesses' surplus and bankruptcies; machines and tools). `priceDKK` is the current bid, not the final price; dab's is without the buyer's fee and VAT. Lots end within days and are mostly collected.

## When it fails

| Exit / case | Do |
|---|---|
| `bin/second-hand-denmark` missing | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 0, some sites `failed` | Answer from the sites that worked and name the ones that failed with their `reason`. A site's own failure (Drift, exit 3; a block, exit 5) is that site skill's: follow its SKILL.md's "When it fails" by running it directly |
| 1, `kind` `failed` | `search`: every site failed, tell the user the reasons in `error.sites`. `show`: the site timed out or crashed, see `message` |
| 1, `kind` `bug` | Tell the user and offer to file it with `second-hand-denmark-feedback`. File only on a yes |
| 2 | Fix the flags (`shd help`); `show` exits 2 for a listing that is gone |
| `show`, any other exit | The error is the site skill's own (`kind`, `next`, `blocked`, plus `site`): follow that site's SKILL.md "When it fails" for the code |
| 3 (`check`) | A mapped category no longer exists on a site: offer to report it with `second-hand-denmark-feedback`. Searches still work; that site fails or skips for the key |
| 1 (`check`) | A site could not be asked (`failed[]` on stdout gives its reason): nothing is known to be gone; retry later |

## When NOT to use

- Buying, bidding, making an offer, messaging or contacting a seller, favourites and saved searches: the user does those on the site. Every command here only reads.
- Anything about the seller beyond private or business: no site skill reads names, contact details or ratings.
- Cars, property and jobs: no shared category covers them (Gul og Gratis and Klaravik have vehicles, through their own skills).
- Bulk scraping or automated polling: each search sends a request or two to every site, and Facebook blocks busy addresses.
