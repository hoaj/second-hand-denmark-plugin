// The search answer's filter trees (category → sub_category → product_category, region → town), shared by
// `listing search` (to check an id) and `category list` (to list one level).
export type Node = { value: string; display_name: string; hits?: number; filter_items?: Node[] };

/**
 * The node with this id anywhere in the tree, or undefined. An id the site does not know, when the search selected it,
 * comes back as a node of its own named after the id ("category_0.9999", "209999" for location 0.209999): that is no node.
 */
export function findNode(items: Node[], id: string): Node | undefined {
  for (const n of items) {
    if (n.value === id) return n.display_name.endsWith(id.split(".").pop()!) ? undefined : n;
    const hit = findNode(n.filter_items ?? [], id);
    if (hit) return hit;
  }
  return undefined;
}
