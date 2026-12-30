// From captures/category-list/GET-c1-c2.shape.json: a top-level category's page (/:c1/ redirects to its first
// subcategory) has a left menu with that top-level category's whole tree, down to the fourth level.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /:c1/",
  effect: "read",
  rest: { method: "GET", path: "/:c1/" },
  variables: z.object({ c1: z.string().min(1) }),
  html: {
    fields: {
      // Each link: "Brugte Døre (4.496)", the count (units in stock) shown on some levels only.
      links: {
        each: "a",
        in: "nav.left-menu",
        fields: { href: { css: ":scope", attr: "href" }, name: ":scope", count: "span" },
      },
    },
  },
  response: z.object({
    links: z.array(z.object({ href: z.string().min(1), name: z.string().min(1), count: z.string().nullable() })).min(1),
  }),
  needs: { c1: { value: "doere-vinduer" } },
});
