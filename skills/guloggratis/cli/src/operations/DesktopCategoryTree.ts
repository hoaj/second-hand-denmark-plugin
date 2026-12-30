// From captures/category-list/DesktopCategoryTree.shape.json: the category column of the search
// page. Without a category it lists the top level; with one, that category and its children (for
// a leaf: its parent and the leaf's siblings).
import { z } from "zod";
import { defineOperation } from "../runtime/operation";

const category = z.object({ title: z.string().min(1), url: z.string().min(1), listingCount: z.number().nullable(), isLeaf: z.boolean() });

export default defineOperation({
  name: "DesktopCategoryTree",
  effect: "read",
  graphql: `query DesktopCategoryTree($filterQuery: SearchFiltersInput!) {
  filterCategories(filterQuery: $filterQuery) {
    parentCategory { title url listingCount isLeaf }
    categories { title url listingCount isLeaf }
  }
}`,
  variables: z.object({
    filterQuery: z.object({ category: z.string().min(1).optional(), weapons: z.boolean(), categoryFields: z.array(z.unknown()) }),
  }),
  response: z.object({
    data: z.object({
      filterCategories: z.object({ parentCategory: category.nullable(), categories: z.array(category) }),
    }),
  }),
  needs: { filterQuery: { value: { weapons: true, categoryFields: [] } } },
});
