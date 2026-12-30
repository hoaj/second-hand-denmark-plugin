// The site this CLI skill wraps: Vinted's Danish site, public, no sign-in.
// Never store personal data: no seller names, logins, ids or ratings.
import { defineSite, type Auth } from "./runtime/site";

const USER_AGENT = "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)";
const ACCEPT_LANGUAGE = "da-DK,da;q=0.9";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "vinted",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.2",
  generatedWith: "0.37.0",
  origin: "https://www.vinted.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // Public, no sign-in. vinted.dk's pages ask api.vinted.dk (svc-catalogue, svc-filters), which answers only
  // with the anonymous access_token_web cookie (a public-scope JWT, about 24 h) that GET / sets for .vinted.dk.
  // Those Operations name that host in rest.host (runtime/operation.ts; the Starter code has no such field).
  // An item's own page (/items/:id) is server-rendered on www and needs no cookie.
  // The user-agent says what this is rather than claiming a Chrome it is not. site.headers go to the origin
  // (www) only, so bootstrap returns it as a session header too, which every Operation sends, api.vinted.dk's included.
  // accept-language: the item page's labels in Danish, as the API's (plain fetch would send this machine's locale).
  headers: { "user-agent": USER_AGENT, "accept-language": ACCEPT_LANGUAGE },
  bootstrap: async (ctx) => {
    const res = await ctx.fetch(`${ctx.origin}/`, { headers: { "user-agent": USER_AGENT, "accept-language": ACCEPT_LANGUAGE } });
    if (!res.ok) throw new Error(`front page answered HTTP ${res.status}`);
    await res.body?.cancel();
    const token = (await ctx.cookies()).access_token_web;
    if (!token) throw new Error("front page set no access_token_web cookie");
    // locale: da-DK makes the API's labels (condition, categories) Danish instead of French.
    return { headers: { cookie: `access_token_web=${token}`, locale: "da-DK", "user-agent": USER_AGENT, "accept-language": ACCEPT_LANGUAGE } };
  },
  // No Task sends anything but GET, and nothing triggers a write.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. It only reads: every write is the
  // user's own, on vinted.dk. Members' pages hold personal data, which this plugin never reads.
  never: [
    { path: "/checkout*", why: "Buying or paying is the user's own, on vinted.dk" },
    { path: "/transaction*", why: "Buying, paying or making an offer is the user's own, on vinted.dk" },
    { path: "/inbox*", why: "Messaging a seller is the user's own, on vinted.dk" },
    { path: "/member/*", why: "Members' profiles hold personal data, which this plugin never reads" },
    { path: "/items/new*", why: "Creating or editing a listing is the user's own, on vinted.dk" },
    { method: "POST", path: "/*", why: "Every write (buying, offers, messaging, favouriting, listing, tracking and view counters) is the user's own, on vinted.dk" },
    { method: "PUT", path: "/*", why: "Every write is the user's own, on vinted.dk" },
    { method: "PATCH", path: "/*", why: "Every write is the user's own, on vinted.dk" },
    { method: "DELETE", path: "/*", why: "Every write is the user's own, on vinted.dk" },
  ],
  accounts: async () => [],
});
