// From captures/category-list/GET-kategorier.shape.json: the page itself carries the categories.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /kategorier/",
  effect: "read",
  rest: { method: "GET", path: "/kategorier/" },
  html: {
    fields: {
      categories: {
        each: "li",
        in: "main ul.grid", // the category grid, the first grid list in the page's main part
        fields: {
          href: { css: "a[href^='/kategorier/']", attr: "href" },
          name: "h3",
          count: "div.btn", // "Se alle 385"
        },
      },
    },
  },
  variables: z.object({}),
  response: z.object({
    categories: z
      .array(z.object({ href: z.string().min(1), name: z.string().min(1), count: z.string().nullable() }))
      .min(1),
  }),
});
