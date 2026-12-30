---
name: second-hand-denmark
description: "Use when the user wants to find a used item, car, motorcycle or boat across Danish second-hand sites at once (DBA, Gul og Gratis, Facebook Marketplace, Vinted, Bilbasen, Sellpy, Røde Kors Genbrug, Børneloppen, Genbyg, Auktionshuset dab, Klaravik), from private sellers in Denmark, by one shared Danish category, words, price and town, sorted by newest or price, or wants one listing from any of them in full. Read-only, no login."
---
<!-- version: 0.2.2 -->

# second-hand-denmark

- `bin/second-hand-denmark` (`bin/second-hand-denmark.exe` on Windows) in this skill's folder searches all the plugin's site skills at once; below, `shd` means that path. Every command prints one JSON document on stdout. A failure prints `{"error": {"kind", "message"}}` on stderr.
- It runs each site skill's own CLI (`../<site>/bin/<site>`) and fetches a missing one with that skill's `install.sh` on first use. Each is a download of up to about 100 MB, so the first search fetches every site in its category and can take several minutes; `--sites` fetches only the sites named. `shd sites` shows which are installed.
- The site skills stay usable on their own: use one directly for a site's own filters (DBA's condition and listing type, DBA's and Bilbasen's make, year, km and fuel, Vinted's brand, Sellpy's size, Klaravik's sold auctions), for dealers (`--seller business`) or for more pages of one site.

## Commands

| Command | Flags | Does |
|---|---|---|
| `shd categories` | | The shared categories: `key`, Danish `name`, and each site's own category id (`null`: not on that site, `"*"`: the whole site, searched without a category; Genbyg and Børneloppen then need `--query`) |
| `shd search` | `--category <key>` a key from `categories`, required<br>`[--query <text>]` free text<br>`[--min-price <kr>]` `[--max-price <kr>]` whole kroner<br>`[--sort relevance\|newest\|price-asc\|price-desc]` default relevance<br>`[--sites dba,vinted,...]` only these sites (Vinted runs only when named here)<br>`[--location <place>]` any Danish town, village or postcode (`Viby, Aarhus` when names repeat)<br>`[--page <n>]` passed to every site | Every site that has the category at once, each with its own category id; private sellers and listings in Denmark only; the listings merged |
| `shd show` | `--site <skill>` `--id <id or url>` from a search listing | One listing in full: description, condition, images, category, attributes, sold |
| `shd sites` | | Each site skill: what it covers and its limits, its version, whether its binary is installed |
| `shd check` | | Asks every site whether each mapped category id still exists |

Also `help` and `version`.

## How to use

1. Run `shd categories` and pick the key that fits the user's item (`moebler`, `cykler`, `toej-dame`, `elektronik`, `biler`, `baade`, ...). Every search needs one: it decides which sites are asked. With no key that fits, take the closest broader one (`boligtilbehoer`, `sport`, `maskiner`) and narrow with `--query`, or use a site skill directly.
2. Run `shd search --category <key>`, with `--query` for the item itself (a category alone lists everything in it). Add `--max-price`, `--sort newest` or `--location Viborg` when the user asks.
3. Read `sites[]` before answering: `ok` sites gave `count` listings (of `total` when the site says), `skipped` ones had no category for the key (`reason`), `failed` ones give the site's own exit code and message. Tell the user which sites were searched and which were not.
4. For one listing in full, run `shd show --site <listing's site> --id <listing's url>`.

Output: `{ query, category, sort, sites: [{ site, status, reason, total, count, exitCode }], listings: [{ site, id, url, title, priceDKK, location, publishedAt, imageUrl, condition, sellerType, shipping }] }`.

Sorting: `relevance` takes each site's results in turn in the site's own order; `newest` sorts by `publishedAt` and `price-asc`/`price-desc` by `priceDKK`, with listings that have none last (Vinted, Bilbasen, Genbyg, Børneloppen and dab give no date). Each site returns one page (up to 12 on Vinted, 20 to 60 on most, about 100 on Facebook), so a search shows the top of each site, not all matches.

Private sellers and Denmark only, always: the marketplaces where private people and dealers mix (DBA, Gul og Gratis, Vinted, Bilbasen) are asked for private sellers, and a listing any of them or Facebook marks `business` is dropped. Facebook cannot tell private sellers from businesses, so its listings (`sellerType` null) may include dealers', and its `reason` says so. The second-hand businesses (Sellpy, Røde Kors Genbrug, Børneloppen's stand renters, Genbyg, dab, Klaravik) are searched as they are: they sell used goods themselves. Every site skill leaves out listings outside Denmark (Færøerne and Grønland count as Denmark). For dealers' listings, use a site skill directly with `--seller business` or `all`.

`--location` takes any Danish town, village or postcode, as facebook-marketplace's own `location list` does. Facebook searches around it (Facebook skips a place with no city page near it, such as Anholt; without `--location` it searches around København and says so). DBA, Gul og Gratis and Bilbasen get the place's region, found from its postcode (a place without one takes the nearest place's), so expect listings from the wider region. The other sites search all of Denmark, and say so in their `reason`; Genbyg and Sellpy ship everything.

## What each site covers

Run `shd sites` for the full notes. In short:

- **dba**: DBA's Markedspladsen, the largest, with given-away and wanted items too, and its vehicles (cars, motorcycles, scooters, ATVs, boats, caravans, motorhomes). No property.
- **guloggratis**: Gul og Gratis, all categories, vehicles and boats included.
- **facebook-marketplace**: read signed out, about 100 listings around the place from several page loads a few seconds apart (about 20 s). No vehicle category. Facebook shows a sign-in wall to an address that asks often, so search it sparingly (`--sites` without it for repeated searches).
- **vinted**: searched only when `--sites` names it. Clothes, kids' things, books, home, electronics; no furniture or vehicles. Each listing that may be Danish is checked on its own page, so a page holds 0 to 12 listings and clothes give few. vinted.dk allows about 15 listing pages a minute: don't repeat a search that includes Vinted within a minute.
- **bilbasen**: used cars, vans and motorhomes (`biler`, `varebiler`, `autocampere`), no leasing; most of Bilbasen is dealers', so private sellers are few. No motorcycles, caravans or boats.
- **sellpy**: one business reseller, mostly clothes, ships everything.
- **rodekors-genbrug**: Red Cross charity shops' webshop; furniture is mostly collected at the shop.
- **boerneloppen**: children's goods only, from 16 stores; items sell within days.
- **genbyg**: one business seller of reclaimed building materials in Kastrup.
- **dab** and **klaravik**: auctions (businesses' surplus and bankruptcies; machines and tools). `priceDKK` is the current bid, not the final price; dab's is without the buyer's fee and VAT. Lots end within days and are mostly collected. Not in the vehicle keys, which hold private sellers only: use the site skill directly for auction cars, vans or boats.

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
- Dealers' listings (a car dealer's stock, a shop on DBA): this search keeps private sellers only on the mixed marketplaces. Use the site skill directly with `--seller business`.
- Listings abroad (Sweden, Germany, other Vinted countries): every site skill leaves them out.
- Property, jobs, leasing: no site here covers them.
- Bulk scraping or automated polling: each search sends a request or two to every site, and Facebook blocks busy addresses.
