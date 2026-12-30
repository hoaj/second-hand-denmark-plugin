// Facebook Marketplace, read signed out: the search, category and listing pages carry their data as Relay preloaded
// JSON in their HTML (HTML Operations that read the page's JSON scripts, lib/relay.ts). Never store personal data:
// the seller's name, id, picture and ratings are in that JSON and are never read.
import { defineSite, type Auth } from "./runtime/site";

const WRITES = "Writing to Facebook in any way (buying, messaging, saving, offering, bidding, listing, view counters): the skill only reads Marketplace signed out";

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "facebook-marketplace",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.1.0",
  generatedWith: "0.37.0",
  origin: "https://www.facebook.com",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: true,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // Facebook gives the listings only to a real browser: a plain fetch with an honest user-agent gets the page's empty
  // shell (measured 2026-12-30). So every request leaves from a Chrome tab on the origin, with Chrome's own headers;
  // the CLI never claims to be a browser over plain fetch.
  transport: "browser",
  // Facebook's front page runs scripts that send logging POSTs (/ajax/bz, /ajax/qm) and GraphQL calls, and the tab
  // needs no cookie or challenge from it: so it is answered locally with an empty page and the tab sends nothing but
  // the CLI's own GETs.
  frontPage: false,
  // Any plain fetch names this plugin honestly; under transport "browser" Chrome sends its own user-agent instead.
  headers: { "user-agent": "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)" },
  // Facebook sends a signed-out address that has asked much lately to its sign-in page (measured 2026-12-06 in
  // hoaj/facebook-groups-plugin: a 302 to /login/?next=…). Paths only: every signed-out Marketplace page also shows a
  // "See more on Facebook" dialog with a sign-in form, so a selector would call every reading walled.
  signInWall: { paths: ["/login", "/login.php"] },
  // Non-GET requests the pages send that change no data (token refresh, post-login), so
  // check --writes lets them through; every other non-GET is aborted while a trigger runs.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says: what the maintainer decided
  // it must never do (place an order, pay, delete the account). { method?, path, why } or
  // { graphql, why }; see the generator's reference/contracts.md.
  // The CLI sends only GETs of Marketplace pages; the browser tab aborts every other request its page sends
  // (runtime/transport.ts). These hold for every request the CLI or its Chrome sends.
  never: [
    { method: "POST", path: "/*", why: WRITES },
    { method: "PUT", path: "/*", why: WRITES },
    { method: "PATCH", path: "/*", why: WRITES },
    { method: "DELETE", path: "/*", why: WRITES },
    { path: "/marketplace/checkout*", why: "Buying or paying for a listing" },
    { path: "/messages*", why: "Messaging a seller" },
    { path: "/marketplace/create*", why: "Creating or editing a listing" },
  ],
  accounts: async () => [],
});
