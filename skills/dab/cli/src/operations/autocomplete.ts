// From captures/listing-search/GET-search-api-autocomplete.shape.json: the header search box's suggestions,
// about ten lots across every auction (no prices), plus categories and auctions whose names match.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /search/api/autocomplete",
  effect: "read",
  rest: { method: "GET", path: "/search/api/autocomplete", query: (v) => ({ term: v.term }) },
  variables: z.object({ term: z.string().min(1) }),
  response: z.array(z.object({ type: z.string(), url: z.string() })),
  needs: { term: { value: "stk" } }, // a word in many lot titles ("2 stk. ...")
});
