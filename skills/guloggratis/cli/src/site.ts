// The site this CLI skill wraps. Public, no sign-in: the GraphQL API at api.guloggratis.dk that
// www.guloggratis.dk's pages call. Searches are GraphQL queries sent as POST; they only read.
// Never store personal data: no query asks for a seller's name, phone, avatar, ratings or user id.
import { defineSite, type Auth } from "./runtime/site";

const group = (why: string, names: string[]) => names.map((graphql) => ({ graphql, why }));

export default defineSite({
  plugin: "second-hand-denmark",
  skill: "guloggratis",
  repo: "hoaj/second-hand-denmark-plugin",
  version: "0.2.0",
  generatedWith: "0.37.0",
  origin: "https://api.guloggratis.dk",
  graphqlPath: "/graphql",
  auth: "none" as Auth,
  needsChrome: false,
  // Whether the plugin repo's daily drift check (.github/workflows/drift-check.yml) runs this skill's read-only `check`. add-skill
  // asks; false keeps the skill out of it (a site that must not see traffic from CI, a short-lived sign-in).
  dailyCheck: true,
  // Public GraphQL; no cookie or token needed.
  bootstrap: async () => ({ headers: {} }),
  // The user-agent says what this is rather than claiming a Chrome it is not.
  headers: { accept: "application/json", "user-agent": "second-hand-denmark-plugin (+https://github.com/hoaj/second-hand-denmark-plugin)" },
  // GraphQL queries pass on their own; nothing else the pages send is read-only.
  readOnlyRequests: [],
  // Requests this CLI never sends, whatever a command or --confirm says: the site's view counters and
  // its main mutations for buying, bidding, messaging, favourites and listings (by the names its
  // frontend sends), and every PUT, PATCH and DELETE. A GraphQL mutation not named here is still
  // never sent: every Operation is a query, and check --writes aborts mutations.
  never: [
    ...group("Counting a view or a search: the CLI only reads", [
      "RegisterListingView", "RegisterSearchView", "SearchListingView", "SearchPromotedListingEvent", "ListingSliderView",
    ]),
    ...group("Buying, paying or bidding", ["BuyNowCreateTransaction", "CreateTransactionFromListing", "TransactionBuyNow", "PlaceAuctionBid", "SendBid"]),
    ...group("Messaging or contacting a seller", ["SendMessage", "ListingConversationCreateNew", "ContactBusiness", "MessageListingBusinessOwner"]),
    ...group("Saving a favourite listing or search", ["SetUserFavoriteListing", "CreateFavoriteSearch"]),
    ...group("Creating, editing or deleting a listing", ["InitializeListing", "PublishListing", "DeleteListings"]),
    { method: "POST", path: "/event*", why: "Sending a tracking event: the CLI only reads" },
    { method: "PUT", path: "/*", why: "Changing anything on the site: the CLI only reads" },
    { method: "PATCH", path: "/*", why: "Changing anything on the site: the CLI only reads" },
    { method: "DELETE", path: "/*", why: "Deleting anything on the site: the CLI only reads" },
  ],
  accounts: async () => [],
});
