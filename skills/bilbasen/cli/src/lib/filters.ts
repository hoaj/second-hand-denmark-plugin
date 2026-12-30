import type { FilterTree } from "../operations/searchListings";

type Option = { name?: string; value?: string };
type Filter = { key?: string; optionValues?: Option[]; dependantOptionValues?: { parentValue: string; optionValues: (Option & { optionValues?: Option[] })[] }[]; filterOptions?: Filter[] };
export type Model = { name: string; value: string; optionValues?: { name: string; value: string }[] };

const named = <T extends Option>(o: T): o is T & { name: string; value: string } => typeof o.name === "string" && o.name !== "" && typeof o.value === "string" && o.value !== "";

/** The filter named `key` anywhere in the search answer's groups. */
export function findFilter(tree: FilterTree, key: string): Filter | undefined {
  for (const f of tree as Filter[]) {
    if (f.key === key) return f;
    const inner = f.filterOptions && findFilter(f.filterOptions as FilterTree, key);
    if (inner) return inner;
  }
  return undefined;
}

/** The option values of the filter `key` (Category, Make, Region, ...). */
export const optionValues = (tree: FilterTree, key: string) => (findFilter(tree, key)?.optionValues ?? []).filter(named);

/** A make's models as the search answer lists them once the make is selected: models and model series. */
export const modelsOf = (tree: FilterTree, make: string): Model[] =>
  (findFilter(tree, "Model")?.dependantOptionValues?.find((d) => d.parentValue === make)?.optionValues ?? [])
    .filter(named)
    .map((m) => ({ name: m.name, value: m.value, optionValues: m.optionValues?.filter(named) }));

/** Every model value a make takes, the models inside a series included. */
export const allModelValues = (models: Model[]) => models.flatMap((m) => [m.value, ...(m.optionValues ?? []).map((c) => c.value)]);

/**
 * A category id: the vehicle type, then optionally the make and the model, joined by "/"
 * (Car, Car/VW, Car/VW/Golf VII). Bilbasen's own values; no make holds a "/", and a model's rest of the id is the model.
 */
export function parseCategory(id: string): { category: string; make?: string; model?: string } {
  const [category, make, ...model] = id.split("/");
  return { category: category!, make: make || undefined, model: model.length ? model.join("/") : undefined };
}

/** A failure message naming the value with other casing when the site knows one, so "vw" points to "VW". */
export function unknownValue(flag: string, value: string, known: string[], hint: string): string {
  const near = known.find((k) => k.toLowerCase() === value.toLowerCase());
  return near ? `No ${flag} "${value}" on Bilbasen; did you mean "${near}"?` : `No ${flag} "${value}" on Bilbasen: ${hint}`;
}
