// Marketplace categories, by the slug Facebook's own URLs use (/marketplace/<city>/<slug>). The signed-out pages carry
// no category tree, so this is a fixed table of slugs checked to open a search-backed category page in Copenhagen
// (measured 2026-12-30); an unknown slug falls back to the Marketplace front page. Children: their Facebook category id
// is one of the parent's. Names are Facebook's own, in English as it shows them signed out. Vehicles and property rentals are left out: their pages carry no search feed.

export const CATEGORIES = [
  { id: "apparel", name: "Apparel", parentId: null },
  { id: "electronics", name: "Electronics", parentId: null },
  { id: "entertainment", name: "Entertainment", parentId: null },
  { id: "family", name: "Family", parentId: null },
  { id: "toys", name: "Toys & Games", parentId: "family" },
  { id: "pets", name: "Pet Supplies", parentId: "family" },
  { id: "free", name: "Free Stuff", parentId: null },
  { id: "garden", name: "Garden & Outdoor", parentId: "home" },
  { id: "hobbies", name: "Hobbies", parentId: null },
  { id: "bicycles", name: "Bicycles", parentId: "hobbies" },
  { id: "instruments", name: "Musical Instruments", parentId: "hobbies" },
  { id: "sports", name: "Sporting Goods", parentId: "hobbies" },
  { id: "home", name: "Home Goods", parentId: null },
  { id: "furniture", name: "Furniture", parentId: "home" },
] as const;

export const isCategory = (id: string) => CATEGORIES.some((c) => c.id === id);
