// The site this CLI skill wraps. Written by add-skill, then edited by the agent from the Capture.
// Never store personal data.
import { defineSite, type Auth } from "./runtime/site";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "genbyg",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.2",
  generatedWith: "0.37.0",
  origin: "https://genbyg.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // Genbyg answers plain fetch with no cookie or token (nginx + Varnish, no bot wall). The user-agent says what
  // this is rather than claiming a Chrome it is not. No cookie is ever sent, so every call starts a fresh PHP
  // session: the category filters the site keeps in its session never leak from one search into the next.
  headers: { "user-agent": "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)" },
  // When the site refuses plain fetch but answers a browser (a 403 or a challenge page where the
  // Capture saw JSON), send every request from a Chrome tab on the site instead. Slower: Chrome
  // starts once per run. browserWindow: true when it also refuses headless Chrome (check --writes's triggers too).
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
  // The search form and a category's filter form POST to these and only read: they answer the product cards.
  readOnlyRequests: ["/rest/search", /^https:\/\/genbyg\.dk\/[^?]+\/load(\?|$)/],
  // Requests this CLI never sends, whatever a command or --confirm says: what the maintainer decided
  // it must never do (place an order, pay, delete the account). { method?, path, why } or
  // { graphql, why }; see the generator's reference/contracts.md.
  never: [
    { method: "POST", path: "/rest/login", why: "Signing in: the plugin reads the public shop only" },
    { method: "POST", path: "/rest/forgotlogin", why: "Asking for a new password" },
    { method: "POST", path: "/rest/newsletter/*", why: "Signing up for the newsletter" },
    { path: "/din-kurv*", why: "The basket, reserving items and checking out: the user always buys and pays on the site" },
    { path: "/checkout*", why: "Checking out and paying: the user always buys and pays on the site" },
    { method: "POST", path: "/rest/*bud*", why: "Making an offer (Gi' et bud): the user bids on the site" },
    { method: "POST", path: "/rest/*bid*", why: "Making an offer (Gi' et bud): the user bids on the site" },
    { method: "POST", path: "/rest/*agent*", why: "Creating a product agent (a search alert by e-mail)" },
    { path: "/*/filter/reset", why: "Resetting a category filter kept in a PHP session: the CLI keeps no session" },
  ],
  accounts: async () => [],
});
