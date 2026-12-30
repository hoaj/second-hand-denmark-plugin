// The site this CLI skill wraps: Bilbasen's used vehicles, public, no sign-in.
// Never store personal data: no seller names, addresses, phone numbers or ids.
import { defineSite, type Auth } from "./runtime/site";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "bilbasen",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.0",
  generatedWith: "0.37.0",
  origin: "https://www.bilbasen.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // Bilbasen's pages sit behind an AWS WAF challenge, but the two APIs the CLI reads (search and listing) answer
  // plain fetch with no cookie or token. The user-agent says what this is rather than claiming a Chrome it is not.
  headers: { "user-agent": "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)" },
  // The search is a POST that only reads.
  readOnlyRequests: ["/api/search/by-request"],
  // Requests this CLI never sends, whatever a command or --confirm says. It only reads: every write is out. The search
  // is a POST, so POST is forbidden path by path rather than as POST /*.
  never: [
    { path: "/Action/*", why: "Writing to or contacting a seller is the user's own, on bilbasen.dk" },
    { path: "/api/search/favorites*", why: "Favouriting a listing is the user's own, on bilbasen.dk" },
    { path: "/api/search/savedsearches*", why: "Saving a search (søgeagent) is the user's own, on bilbasen.dk" },
    { path: "/api/search/userdata*", why: "The signed-in user's data, which this plugin never reads" },
    { path: "/api/bas-vip-site/userdata*", why: "The signed-in user's data, which this plugin never reads" },
    { path: "/user*", why: "The user's account is their own, on bilbasen.dk" },
    { method: "POST", path: "/api/bas-vip-site/*", why: "Every write on a listing (favourite, contact, finance offer) is the user's own, on bilbasen.dk" },
    { method: "POST", path: "/api/frontpage/*", why: "Signing up for newsletters is the user's own, on bilbasen.dk" },
    { method: "POST", path: "/api/sda-publicapi/*", why: "Ad requests are no part of reading listings" },
    { method: "POST", path: "/webapi/*", why: "Tracking and every other write are no part of reading listings" },
    { method: "PUT", path: "/*", why: "Every write is the user's own, on bilbasen.dk" },
    { method: "PATCH", path: "/*", why: "Every write is the user's own, on bilbasen.dk" },
    { method: "DELETE", path: "/*", why: "Every write is the user's own, on bilbasen.dk" },
  ],
  accounts: async () => [],
});
