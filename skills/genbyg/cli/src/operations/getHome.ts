// From captures/category-list/GET-root.shape.json: the front page's main menu names the top-level categories.
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

export default defineOperation({
  name: "GET /",
  effect: "read",
  rest: { method: "GET", path: "/" },
  variables: z.object({}),
  html: {
    fields: {
      top: {
        each: "ul.header__nav__menu__main > li > a",
        in: "nav.header__nav__menu",
        fields: { href: { css: ":scope", attr: "href" }, name: ":scope" },
      },
    },
  },
  response: z.object({
    top: z.array(z.object({ href: z.string().min(1), name: z.string().min(1) })).min(1),
  }),
});
