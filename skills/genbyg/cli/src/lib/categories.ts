// The category tree: top level from the front page's menu, everything below from a top-level category's left menu.
import { categoryId } from "./genbyg";

export type Category = { id: string; name: string; parentId: string | null; count: number | null };

// Top-level menu entries that are no product category (an info page without a category tree).
export const NOT_CATEGORIES = new Set(["b2b"]);

const parentOf = (id: string) => (id.includes("/") ? id.slice(0, id.lastIndexOf("/")) : null);

/** "Brugte Døre (4.496)" → name "Brugte Døre", count 4496 (units in stock, not listings). */
export function fromMenu(links: { href: string; name: string; count: string | null }[]): Category[] {
  const seen = new Set<string>();
  const out: Category[] = [];
  for (const l of links) {
    const id = categoryId(l.href);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const digits = l.count?.replace(/\D/g, "");
    const name = (l.count ? l.name.replace(l.count, "") : l.name).replace(/\s+/g, " ").trim();
    out.push({ id, name: name || id, parentId: parentOf(id), count: digits ? Number(digits) : null });
  }
  return out;
}

/** The top-level categories from the front page's menu. */
export function topLevel(top: { href: string; name: string }[]): Category[] {
  return top
    .map((t) => ({ id: categoryId(t.href), name: t.name.replace(/\s+/g, " ").trim(), parentId: null, count: null }))
    .filter((c) => c.id && !c.id.includes("/") && !NOT_CATEGORIES.has(c.id));
}

/** The category tree under `id`'s top-level category, or an input failure when `id` is none of Genbyg's. */
export async function treeOf(
  id: string,
  load: { home: () => Promise<{ top: { href: string; name: string }[] }>; menu: (c1: string) => Promise<{ links: { href: string; name: string; count: string | null }[] }> },
  fail: (message: string) => never,
): Promise<Category[]> {
  const top = id.split("/")[0]!;
  if (!topLevel((await load.home()).top).some((c) => c.id === top)) fail("No such category: run `category list` to see the ids.");
  const tree = fromMenu((await load.menu(top)).links);
  if (id !== top && !tree.some((c) => c.id === id)) fail("No such category: run `category list` to see the ids.");
  return tree;
}
