import type { Ingredient, Product, Version } from "../data";
import { lines } from "../data";
import type { Session, WeekPlan } from "./plan";
import { portions } from "./plan";

export type ShopItem = { id: string; name: string; aisle: string; grams: number; pantry: boolean; uses: string[] };

const PANTRY_AISLES = new Set(["Herbs and spices", "Oils and vinegar", "Baking"]);
export const AISLE_ORDER = ["Fruit and veg", "Meat", "Dairy and eggs", "Bakery", "Rice and pasta", "Legumes and canned",
  "Sauces and condiments", "Nuts and seeds", "Health foods", "Frozen", "Liquor", "Baking", "Oils and vinegar", "Herbs and spices", "Other"];

export function isPantry(id: string, ing: Ingredient): boolean {
  return PANTRY_AISLES.has(ing.aisle) || id.startsWith("stock_") || id === "salt";
}

/** Raw or dry weights to buy for the planned portions, grouped by ingredient. */
export function shoppingList(plan: WeekPlan, s: Session | "all", by: Record<string, Product>,
                             ings: Record<string, Ingredient>, v: Version = plan.version): ShopItem[] {
  const acc = new Map<string, ShopItem>();
  for (const [sku, n] of portions(plan, s)) {
    const p = by[sku];
    if (!p) continue;
    for (const [id, g] of lines(p, v)) {
      const ing = ings[id];
      if (!ing || id === "water") continue; // tap water, not bought
      const it = acc.get(id) || { id, name: ing.name, aisle: ing.aisle || "Other", grams: 0, pantry: isPantry(id, ing), uses: [] };
      it.grams += g * n;
      if (!it.uses.includes(sku)) it.uses.push(sku);
      acc.set(id, it);
    }
  }
  const order = (a: string) => { const k = AISLE_ORDER.indexOf(a); return k < 0 ? 99 : k; };
  return [...acc.values()].sort((a, b) => order(a.aisle) - order(b.aisle) || b.grams - a.grams);
}

const EGG_G = 50; // one 600 g dozen, edible part about 50 g each (estimate)
export function fmtQty(id: string, grams: number): string {
  if (id === "eggs" || id === "egg") return `${Math.max(1, Math.round(grams / EGG_G))} eggs (about ${Math.round(grams)} g)`;
  if (id === "egg_white" || id === "egg_whites") return `${Math.round(grams)} g (about ${Math.max(1, Math.round(grams / 33))} whites)`;
  if (grams >= 1000) return `${(grams / 1000).toFixed(2).replace(/0$/, "")} kg`;
  if (grams >= 50) return `${Math.round(grams / 5) * 5} g`;
  if (grams >= 5) return `${Math.round(grams)} g`;
  return `${Math.max(0.5, Math.round(grams * 2) / 2)} g`;
}
