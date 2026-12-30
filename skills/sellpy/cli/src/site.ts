// The site this CLI skill wraps: Sellpy (sellpy.dk), through the hosted Algolia search its frontend asks.
// Never store personal data: no seller ids (`user`), bags or stores.
import { defineSite, type Auth } from "./runtime/site";

const UA = "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)";
const SITE = "https://www.sellpy.dk";
const APP_ID = "3LXSU2DN7T"; // the Danish market's Algolia app, the origin's own host

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "sellpy",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.1",
  generatedWith: "0.37.0",
  origin: "https://3lxsu2dn7t-dsn.algolia.net",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // Sellpy's pages hold no data: sellpy.dk's frontend asks its hosted Algolia search (this origin) with a public,
  // search-only key that ships in the site's config bundle. Algolia answers plain fetch with that key; no
  // cookie, no bot wall. The user-agent says what this is rather than claiming a Chrome it is not.
  headers: { "user-agent": UA },
  // The key: the front page names its config bundle (/market/cached/config.prod.<hash>.bundle.js, the hash
  // changes with each deploy), and that bundle lists, per market, the Algolia app id and its search key. The
  // app id is this origin's own (a new one would be a new origin: Drift); the key is read fresh, and again
  // after a 403, so a rotated key heals itself.
  bootstrap: async (ctx) => {
    const get = async (url: string) => {
      const res = await ctx.fetch(url, { headers: { "user-agent": UA } });
      if (!res.ok) throw new Error(`${url} answered HTTP ${res.status}`);
      return res.text();
    };
    const home = await get(`${SITE}/`);
    const bundle = home.match(/\/market\/cached\/config\.prod\.[\w-]+\.bundle\.js/)?.[0];
    if (!bundle) throw new Error("sellpy.dk's front page names no config.prod bundle");
    const config = await get(`${SITE}${bundle}`);
    const key = config.match(new RegExp(`applicationId:\\s*[\`'"]${APP_ID}[\`'"]\\s*,\\s*searchKey:\\s*[\`'"](\\w+)[\`'"]`))?.[1];
    if (!key) throw new Error(`sellpy.dk's config bundle holds no search key for Algolia app ${APP_ID}`);
    return { headers: { "x-algolia-application-id": APP_ID, "x-algolia-api-key": key } };
  },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  // Algolia's search and get-objects calls are POSTs that only read; they are declared read Operations.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. It only reads: buying, paying,
  // favouriting, account and view-counting calls go to other hosts, and Algolia's own writes need an admin key.
  never: [
    { method: "PUT", path: "/*", why: "Creating or replacing a listing (a write to Sellpy's search index)" },
    { method: "PATCH", path: "/*", why: "Editing a listing" },
    { method: "DELETE", path: "/*", why: "Deleting a listing" },
    { method: "POST", path: "/1/indexes/*/batch", why: "Creating or editing listings in bulk" },
    { method: "POST", path: "/1/indexes/*/partial", why: "Editing a listing" },
    { method: "POST", path: "/1/indexes/*/clear", why: "Deleting every listing" },
    { method: "POST", path: "/1/indexes/*/deleteByQuery", why: "Deleting listings" },
    { method: "POST", path: "/1/indexes/*/operation", why: "Copying or moving Sellpy's search index" },
    { method: "POST", path: "/1/keys*", why: "Creating search keys" },
    { method: "POST", path: "/1/events*", why: "Recording clicks, item views or purchases (view counters that feed Sellpy's ranking)" },
    { path: "/checkout*", why: "Checking out and paying: the user always buys and pays" },
    { path: "/payment/*", why: "Paying" },
    { path: "/order/*", why: "Placing or changing an order" },
    { path: "/my-shopping/*", why: "Adding to the cart or favouriting a listing" },
    { graphql: "registerItemViewMutation", why: "Counting an item view" },
    { graphql: "optionalAnonymousSignup", why: "Creating an anonymous Sellpy account" },
  ],
  accounts: async () => [],
});
