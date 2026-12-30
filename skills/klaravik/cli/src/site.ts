// The site this CLI skill wraps. Written by add-skill, then edited by the agent from the Capture.
// Never store personal data.
import { defineSite, type Auth } from "./runtime/site";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "klaravik",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.1.0",
  generatedWith: "0.37.0",
  origin: "https://www.klaravik.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // When the site refuses plain fetch but answers a browser (a 403 or a challenge page where the
  // Capture saw JSON), send every request from a Chrome tab on the site instead. Slower: Chrome
  // starts once per run. browserWindow: true when it also refuses headless Chrome (check --writes's triggers too).
  // Klaravik's list and auction pages are server-rendered and answer plain fetch with no cookie or token (Azure Front
  // Door, no bot wall). The user-agent says what this is rather than claiming a Chrome it is not.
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
  never: [
    { method: "POST", path: "/api/bid*", why: "Placing a bid: every bid on Klaravik is binding, and bidding is the user's own, on klaravik.dk" },
    { path: "/api/buyer/*", why: "Favouriting an auction or saving a search is the user's own, on klaravik.dk" },
    { path: "/buyer/*", why: "The buyer's own pages (purchases, payments, saved searches) need the user's account" },
    { path: "/login*", why: "Signing in: this plugin reads public pages only" },
    { path: "/register*", why: "Creating an account is the user's own, on klaravik.dk" },
    { path: "/efterlysning*", why: "Sending a wanted-item request is the user's own, on klaravik.dk" },
    { method: "POST", path: "/*", why: "Every write (bidding, paying, favouriting, selling, messages) is the user's own, on klaravik.dk" },
    { method: "PUT", path: "/*", why: "Every write is the user's own, on klaravik.dk" },
    { method: "PATCH", path: "/*", why: "Every write is the user's own, on klaravik.dk" },
    { method: "DELETE", path: "/*", why: "Every write is the user's own, on klaravik.dk" },
  ],
  accounts: async () => [],
});
