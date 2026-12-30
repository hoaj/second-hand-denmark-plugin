// The site this CLI skill wraps: Auktionshuset dab's server-rendered pages, public, no sign-in.
// Every Operation is a plain GET of an HTML page (and the search box's JSON suggestions). Never store
// personal data: lot pages name a staff member's phone and e-mail, which the commands drop.
import { defineSite, type Auth } from "./runtime/site";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "dab",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.1.0",
  generatedWith: "0.37.0",
  origin: "https://www.auktionshuset.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // When the site refuses plain fetch but answers a browser (a 403 or a challenge page where the
  // Capture saw JSON), send every request from a Chrome tab on the site instead. Slower: Chrome
  // starts once per run. browserWindow: true when it also refuses headless Chrome (check --writes's triggers too).
  // The user-agent says what this is rather than claiming a Chrome it is not.
  headers: { "user-agent": "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)" },
  // transport: "browser",
  // Only when the public API wants a cookie or token first (one the front page sets): fetch it here, and every
  // request sends the headers it returns.
  // bootstrap: async () => ({ headers: {} }),
  // A public site that shows a busy signed-out visitor its sign-in page instead of the content.
  // Name it, and it exits 5 (blocked "sign-in-wall") instead of Drift:
  // signInWall: { paths: ["/login"], selector: "form#login" },
  // A site that serves an item from one of its own other domains and redirects a read there (an item on
  // its country domain): name those hosts, or such a redirect is Drift. Matched against the whole host
  // name, as if written ^(?:…)$, so it never matches part of one; https and reads only:
  // redirectHosts: /www\.example\.(dk|se)/,
  // Non-GET requests the pages send that change no data (token refresh, post-login), so
  // check --writes lets them through; every other non-GET is aborted while a trigger runs.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says: what the maintainer decided
  // it must never do (place an order, pay, delete the account). { method?, path, why } or
  // { graphql, why }; see the generator's reference/contracts.md.
  // robots.txt disallows /lot/*? (the site-wide search with a query string); a never rule cannot match a
  // query string, so the commands keep to /lot/<hash> and the category and auction pages instead.
  never: [
    { method: "POST", path: "/*", why: "Bidding, buying, paying, saving favourites or sending the contact and newsletter forms: the CLI only reads" },
    { method: "PUT", path: "/*", why: "Changing anything on the site: the CLI only reads" },
    { method: "PATCH", path: "/*", why: "Changing anything on the site: the CLI only reads" },
    { method: "DELETE", path: "/*", why: "Deleting anything on the site: the CLI only reads" },
    { path: "/user/*", why: "Signing in, or a bidder's own pages (bids, favourites, invoices): the CLI reads public pages only" },
  ],
  accounts: async () => [],
});
