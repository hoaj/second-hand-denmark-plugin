// The site this CLI skill wraps: DBA's marketplace (Markedspladsen), public, no sign-in.
// Never store personal data: no seller names, profiles or contact details.
import { defineSite, type Auth } from "./runtime/site";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "dba",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.2",
  generatedWith: "0.37.0",
  origin: "https://www.dba.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // DBA's search API and item pages answer plain fetch with no cookie or token. The user-agent says what
  // this is rather than claiming a Chrome it is not.
  headers: { "user-agent": "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)" },
  // Non-GET requests the pages send that change no data, so check --writes lets them through.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says. It only reads: every write is out.
  never: [
    { path: "/recommerce/buy/*", why: "Buying, paying or making an offer (Fiks færdig, Køb nu, Giv et bud) is the user's own, on dba.dk" },
    { path: "/messages*", why: "Messaging a seller is the user's own, on dba.dk" },
    { path: "/contact*", why: "Contacting a seller is the user's own, on dba.dk" },
    { path: "/favorite-frontend-api/*", why: "Favouriting a listing is the user's own, on dba.dk" },
    { path: "/create-item*", why: "Creating or editing a listing is the user's own, on dba.dk" },
    { path: "/report*", why: "Reporting a listing is the user's own, on dba.dk" },
    { path: "/profile*", why: "Seller profiles hold personal data, which this plugin never reads" },
    { method: "POST", path: "/*", why: "Every write (buying, bidding, messaging, favouriting, listing, view counters) is the user's own, on dba.dk" },
    { method: "PUT", path: "/*", why: "Every write is the user's own, on dba.dk" },
    { method: "PATCH", path: "/*", why: "Every write is the user's own, on dba.dk" },
    { method: "DELETE", path: "/*", why: "Every write is the user's own, on dba.dk" },
  ],
  accounts: async () => [],
});
