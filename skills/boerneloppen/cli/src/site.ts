// The site this CLI skill wraps. Written by add-skill, then edited by the agent from the Capture.
// Never store personal data.
import { defineSite, type Auth } from "./runtime/site";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "boerneloppen",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.2",
  generatedWith: "0.37.0",
  origin: "https://www.boerneloppen.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // When the site refuses plain fetch but answers a browser (a 403 or a challenge page where the
  // Capture saw JSON), send every request from a Chrome tab on the site instead. Slower: Chrome
  // starts once per run. browserWindow: true when it also refuses headless Chrome (check --writes's triggers too).
  // headers: { "x-requested-with": "XMLHttpRequest" }, // sent with every request to the origin, for a site that refuses plain fetch without them
  // Børneloppen's webshop pages answer plain fetch with no cookie or token (nginx, no bot wall). The user-agent says what
  // this is rather than claiming a Chrome it is not.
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
    { method: "POST", path: "/webshop/add-to-cart.json", why: "Putting an item in the cart: buying is the user's own step on the site" },
    { method: "POST", path: "/webshop/remove-from-cart.json", why: "Changing the cart" },
    { path: "/webshop/checkout*", why: "Checking out or paying for an order: the user always pays" },
    { method: "POST", path: "/favoritter/*", why: "Saving an item as a favourite" },
    { method: "POST", path: "/users/*", why: "Signing in to, or changing, a Mit Børneloppen account" },
    { method: "POST", path: "/*booking*", why: "Booking, moving or cancelling a stand, or registering items for sale" },
    // Everything else the site takes by POST (newsletter sign-up, contact and booking forms): the CLI only reads.
    { method: "POST", path: "/*", why: "Sending any form on the site (newsletter, contact, messages to a store)" },
    { method: "PUT", path: "/*", why: "Changing anything on the site" },
    { method: "PATCH", path: "/*", why: "Changing anything on the site" },
    { method: "DELETE", path: "/*", why: "Deleting anything on the site" },
  ],
  accounts: async () => [],
});
