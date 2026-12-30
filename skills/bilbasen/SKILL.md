---
name: bilbasen
description: "Use when the user wants to search used cars, vans, buses, trucks or motorhomes for sale on Bilbasen (bilbasen.dk), Denmark's largest car marketplace, by words, vehicle type, make, model, price, year, kilometres, fuel, region or distance and seller type (private sellers by default), read one listing in full (year, km, fuel, gear, equipment), or list its vehicle types, makes and models. Danish listings only. Read-only, no login."
---
<!-- version: 0.2.2 -->

# bilbasen

- `bin/bilbasen` (`bin/bilbasen.exe` on Windows) in this skill's folder is a CLI for https://www.bilbasen.dk; below, `bilbasen` means that path. Every command prints exactly one JSON document on stdout; progress goes to stderr.
- Write commands (marked in the table) print a dry run without `--confirm`. Show the user the dry run and get an explicit yes before rerunning with `--confirm`.
- A Task that spans several logins or sites is never one command: chain commands from each CLI skill.
- Session, network and input failures are handled here. Only Drift, bugs (a bot block that keeps happening is one), and missing Tasks go to the `second-hand-denmark-feedback` skill.

## Commands

<!-- commands:start -->
| Command | Flags | Does |
|---|---|---|
| `bilbasen category list` | `[--parent <parent>]` a category id from this list (Car, Car/VW, Car/VW/ms-Golf-Serie): its children instead of the vehicle types | Bilbasen's vehicle types, then a type's makes, a make's models and a model series' models, one level at a time |
| `bilbasen listing search` | `[--query <query>]` free text, as Bilbasen's search box takes it<br>`[--category <category>]` a category id as `category list` prints it: a vehicle type (Car, Van, Autocamper), a make (Car/VW) or a model (Car/VW/Golf VII); Car when left out<br>`[--min-price <n>]` lowest cash price in whole kroner<br>`[--max-price <n>]` highest cash price in whole kroner<br>`[--sort <relevance\|newest\|price-asc\|price-desc>]` relevance (default), newest, price-asc or price-desc<br>`[--page <n>]` 1-based page of 30 listings<br>`[--make <make>]` a make as `category list --parent <type>` prints it after the type (VW, Mercedes)<br>`[--model <model>]` a model of --make as `category list --parent <type>/<make>` prints it (Golf VII, or a series: ms-Golf-Serie)<br>`[--min-year <n>]` earliest year of first registration<br>`[--max-year <n>]` latest year of first registration<br>`[--max-km <n>]` most kilometres driven<br>`[--fuel <electric\|petrol\|diesel\|hybrid-petrol\|hybrid-diesel\|plugin-petrol\|plugin-diesel>]` electric, petrol, diesel, hybrid-petrol, hybrid-diesel, plugin-petrol or plugin-diesel<br>`[--region <region>]` the seller's region: københavn, nordsjælland, syd-vestsjælland, lolland-falster, bornholm, fyn, syd-sønderjylland, vestjylland, østjylland or nordjylland<br>`[--zipcode <zipcode>]` a Danish postcode to search around; needs --distance<br>`[--distance <n>]` kilometres from --zipcode<br>`[--seller <private\|business\|all>]` private (default), business (dealers) or all | Search Bilbasen's used cars, vans, buses, trucks and campers by text, type, make, model, price, year, km, fuel, region or distance and seller; 30 listings a page, private sellers unless --seller says otherwise |
| `bilbasen listing show` | `--id <id>` the listing's id or its bilbasen.dk URL, as `listing search` lists them | One vehicle: title, price, description, location (town), images, vehicle type, seller type and attributes (year, km, fuel, gear, equipment ...) |
<!-- commands:end -->

Built-ins: `help` (commands, flags, exit codes as JSON; `<command> --help` prints one command's flags), `check [--op <name>] [--writes]`, `doctor` and `version`. Global flags: `--account <id>`, `--confirm`.

Run the command the user's question needs. There is no setup step; recover only on failure.

`--category` ids have three levels, Bilbasen's own values joined by `/`: a vehicle type (`Car` Personbil, `Van` Varebil inkl. moms, `VanExcludingVat` Varebil ekskl. moms, `Bus`, `Truck` Lastbil, `Autocamper`), a make (`Car/VW`) and a model (`Car/VW/Golf VII`, or a whole series, `Car/VW/ms-Golf-Serie`). Take them from `category list`, then `category list --parent <id>` for the next level. Without `--category` the search covers cars (Personbil), as Bilbasen's does.

`listing search` returns private sellers only unless `--seller business` or `--seller all` is given: most of Bilbasen's listings are dealers'. It returns only listings Bilbasen places in a Danish region; one whose postcode Bilbasen does not know is left out, and `listing show` refuses it (exit 2). `total` is Bilbasen's own count, before that. A `--zipcode` Bilbasen does not know (it would silently search all of Denmark) is an input failure (exit 2). In `listing show`'s description, phone numbers and e-mail addresses the seller typed read `[telefon fjernet]` and `[e-mail fjernet]`, number plates and chassis numbers (VINs) `[reg.nr. fjernet]` and `[stelnummer fjernet]`, and a line naming a registration or chassis number is dropped, since they lead to the owner.

## When it fails

A failure is `{"error": {"kind", "message", "next", ...}}` with a fixed exit code. Do what `next` says:

| Exit / case | kind | Do |
|---|---|---|
| `bin/bilbasen` missing | | Run `bash <this skill's folder>/install.sh` once (Git Bash on Windows), then retry |
| 1 | bug | Tell the user and offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 2 | input | Fix the flags (see `bilbasen help`) |
| 2, error lists accounts | input | Ask the user which account, then pass `--account <id>` on this and later calls |
| 3 | drift | Stop. Offer to file it with `second-hand-denmark-feedback`, passing the envelope. File only on a yes |
| 5 | network | Tell the user the site isn't responding, and stop |
| 5, error has `blocked` | network | Tell the user the site refused the request as automated traffic, and stop; do not retry to find out. Ask the user whether it happens every time; if so, offer a bug report with `second-hand-denmark-feedback` (the site blocks the CLI). File only on a yes |
| 5, `blocked` is `sign-in-wall` | network | Tell the user the site showed its sign-in page instead, as it does to busy signed-out visitors, and stop; do not retry now or work around it. Try again in a few hours; offer a bug report only if it still happens after a day |
| The CLI can't do what the user asked | | Offer a feature request with `second-hand-denmark-feedback` |
| The user asks whether it works, or a failure looks odd | | Run `bilbasen check` and report what it prints |

On Drift the site has changed away from what the CLI understands. Stop the task there. Answer only from what the CLI returns: never work around Drift with `curl`, raw API calls or the browser, because that answer would rest on a response nobody has checked.

## When NOT to use

- Anything the Commands table does not list: offer a feature request instead of improvising, except what the lines at the end of this list name, which the user always does on the site.
- Bulk scraping or automated polling of the site.
- Anything about the seller: the CLI returns no seller name, address, phone number or rating, only whether the seller is private or a dealer, and the town (with postcode in `listing show`). Writing to a seller, financing, insurance, favourites and saved searches (søgeagent) are done on the site.
- Leasing offers, new cars from the factory and wholesale-only deals: the CLI searches cars to buy (Køb), as Bilbasen's default does.
- Motorcycles, caravans, boats and trailers: Bilbasen does not list them.
- When a listing was published, in search results: `publishedAt` is null there; `listing show` has it. A vehicle's condition: always null, as Bilbasen has no such field.
- Listings outside Bilbasen: other Danish second-hand sites are other skills of this plugin.
<!-- never:start -->
- Writing to or contacting a seller is the user's own, on bilbasen.dk. The CLI never sends `/Action/*`; the user does it on the site.
- Favouriting a listing is the user's own, on bilbasen.dk. The CLI never sends `/api/search/favorites*`; the user does it on the site.
- Saving a search (søgeagent) is the user's own, on bilbasen.dk. The CLI never sends `/api/search/savedsearches*`; the user does it on the site.
- The signed-in user's data, which this plugin never reads. The CLI never sends `/api/search/userdata*`; the user does it on the site.
- The signed-in user's data, which this plugin never reads. The CLI never sends `/api/bas-vip-site/userdata*`; the user does it on the site.
- The user's account is their own, on bilbasen.dk. The CLI never sends `/user*`; the user does it on the site.
- Every write on a listing (favourite, contact, finance offer) is the user's own, on bilbasen.dk. The CLI never sends `POST /api/bas-vip-site/*`; the user does it on the site.
- Signing up for newsletters is the user's own, on bilbasen.dk. The CLI never sends `POST /api/frontpage/*`; the user does it on the site.
- Ad requests are no part of reading listings. The CLI never sends `POST /api/sda-publicapi/*`; the user does it on the site.
- Tracking and every other write are no part of reading listings. The CLI never sends `POST /webapi/*`; the user does it on the site.
- Every write is the user's own, on bilbasen.dk. The CLI never sends `PUT /*`; the user does it on the site.
- Every write is the user's own, on bilbasen.dk. The CLI never sends `PATCH /*`; the user does it on the site.
- Every write is the user's own, on bilbasen.dk. The CLI never sends `DELETE /*`; the user does it on the site.
<!-- never:end -->
