// The site this CLI skill wraps: Røde Kors Genbrug's national webshop (rodekorsgenbrug.dk, Shopify), public, no sign-in.
// Its search page asks Clerk.io (api.clerk.io, the origin here) with the shop's public frontend key, which the
// front page's HTML holds (window.theme.clerk.key): bootstrap reads it from there, so a new key needs no release.
// Never store personal data: the collections list holds staff collections named after people, which
// commands/category-list.ts leaves out.
import { defineSite, type Auth } from "./runtime/site";

const USER_AGENT = "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)";
const SHOP = "https://rodekorsgenbrug.dk";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "rodekors-genbrug",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.1",
  generatedWith: "0.37.0",
  origin: "https://api.clerk.io",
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
  headers: { "user-agent": USER_AGENT },
  // transport: "browser",
  // Only when the public API wants a cookie or token first (one the front page sets): fetch it here, and every
  // request sends the headers it returns.
  // A 401 from Clerk (a key it no longer takes) runs it again.
  bootstrap: async (ctx) => {
    const res = await ctx.fetch(`${SHOP}/`, { headers: { "user-agent": USER_AGENT, accept: "text/html" } });
    if (!res.ok) throw new Error(`rodekorsgenbrug.dk's front page answered HTTP ${res.status}`);
    const key = /clerk:\s*\{\s*key:\s*"([A-Za-z0-9]+)"/.exec(await res.text())?.[1];
    if (!key) throw new Error("rodekorsgenbrug.dk's front page holds no Clerk key (window.theme.clerk.key)");
    return { headers: { "user-agent": USER_AGENT }, ids: { clerkKey: key } };
  },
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
  // It only reads. Buying, the basket and the account are the user's own, on rodekorsgenbrug.dk.
  never: [
    { path: "/v2/log/*", why: "Tracking page views, clicks and sales in Clerk, which would count the CLI as a shop visitor" },
    { path: "/cart*", why: "The basket is the user's own, on rodekorsgenbrug.dk" },
    { path: "/checkout*", why: "Buying or paying is the user's own, on rodekorsgenbrug.dk" },
    { path: "/checkouts/*", why: "Buying or paying is the user's own, on rodekorsgenbrug.dk" },
    { path: "/account*", why: "The user's account holds personal data, which this plugin never reads" },
    { method: "POST", path: "/*", why: "Every write (buying, the basket, favourites, tracking) is the user's own, on rodekorsgenbrug.dk" },
    { method: "PUT", path: "/*", why: "Every write is the user's own, on rodekorsgenbrug.dk" },
    { method: "PATCH", path: "/*", why: "Every write is the user's own, on rodekorsgenbrug.dk" },
    { method: "DELETE", path: "/*", why: "Every write is the user's own, on rodekorsgenbrug.dk" },
  ],
  accounts: async () => [],
});
