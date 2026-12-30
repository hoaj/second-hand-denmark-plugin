import { z } from "zod";
import { defineCommand, inputFailure } from "../runtime/command";
import searchListings from "../operations/searchListings";
import { modelsOf, optionValues, parseCategory, unknownValue } from "../lib/filters";

export default defineCommand({
  name: "category list",
  summary: "Bilbasen's vehicle types, then a type's makes, a make's models and a model series' models, one level at a time",
  args: z.object({
    parent: z.string().min(1).optional().describe("a category id from this list (Car, Car/VW, Car/VW/ms-Golf-Serie): its children instead of the vehicle types"),
  }),
  uses: [searchListings],
  output: z.object({
    site: z.string().min(1),
    categories: z.array(z.object({ id: z.string().min(1), name: z.string().min(1), parentId: z.string().nullable(), count: z.number().nullable() })),
  }),
  run: async ({ parent }, { call }) => {
    const p = parent ? parseCategory(parent) : undefined;
    const selectedFilters: Record<string, { value?: Record<string, string>; values?: unknown[] }> = {
      Category: { value: { value: p?.category ?? "Car" } },
      Ownership: { value: { value: "Retail" } },
    };
    if (p?.make) selectedFilters.Make = { values: [{ value: p.make }] };
    const r = await call(searchListings, { page: 1, pageSize: 1, selectedFilters });
    const types = optionValues(r.filterOptions, "Category");
    const node = (id: string, name: string, parentId: string | null) => ({ id, name, parentId, count: null });
    if (!p) return { site: "bilbasen", categories: types.map((t) => node(t.value, t.name, null)) };

    // An unknown vehicle type silently searches cars: check it against the type list.
    if (!types.some((t) => t.value === p.category) || r.searchRequest.selectedFilters.Category.value.value !== p.category)
      inputFailure(unknownValue("vehicle type", p.category, types.map((t) => t.value), "run `category list` for the types."));
    if (!p.make) return { site: "bilbasen", categories: optionValues(r.filterOptions, "Make").map((m) => node(`${p.category}/${m.value}`, m.name, p.category)) };

    const makes = optionValues(r.filterOptions, "Make").map((m) => m.value);
    if (!makes.includes(p.make)) inputFailure(unknownValue("make", p.make, makes, `run \`category list --parent ${p.category}\` for the makes.`));
    const models = modelsOf(r.filterOptions, p.make);
    const makeId = `${p.category}/${p.make}`;
    if (!p.model) return { site: "bilbasen", categories: models.map((m) => node(`${makeId}/${m.value}`, m.name, makeId)) };

    // Only a model series ("ms-Golf-Serie") has a level below it.
    const series = models.find((m) => m.value === p.model);
    if (!series) inputFailure(unknownValue("model", p.model, models.map((m) => m.value), `run \`category list --parent ${makeId}\` for the models.`));
    return { site: "bilbasen", categories: (series.optionValues ?? []).map((m) => node(`${makeId}/${m.value}`, m.name, parent!)) };
  },
});
