/**
 * Food search across every local source, ranked: your foods and recents, MMC meals, AUSNUT 2023 and AFCD R3.
 * Online sources (Open Food Facts, USDA) are in online.ts and are only called when you ask.
 */
import { BY_SKU, DATA, type Nut, type Product } from "../data";
import type { CustomFood, Serving } from "./db";
import { empty, fromRecord, IDX, KEYS, scale, type Vec } from "./nutrients";

export type FoodsDb = {
  keys: string[]; units: Record<string, string>;
  sources: Record<string, { name: string; url: string }>;
  derivation: Record<string, string>;
  foods: [string, string, string, Vec][];
  measures: Record<string, Serving[]>;
};

let cache: Promise<FoodsDb> | null = null;
export function loadFoods(): Promise<FoodsDb> {
  cache ||= import("../../../data/build/foods.json").then((m) => (m.default || m) as unknown as FoodsDb);
  return cache;
}

/** A food the picker can show: per-100 g nutrients (or per serve for MMC), servings, source label. */
export type Food = {
  src: string; ref: string; name: string; brand?: string; per100: Vec | null; perServe?: Vec;
  servings: Serving[]; basis: string; url?: string; deriv?: string;
};

// ---------- MMC meals ----------
const NUT_KEYS: Record<keyof Nut, string> = { energy_kj: "kj", protein_g: "p", fat_g: "f", sat_fat_g: "sf", carbs_g: "c", sugars_g: "s", fibre_g: "fb", sodium_mg: "na" };

/** One serve. Label values where MMC states them; other nutrients estimated from the recipe (AFCD). */
export function mmcServe(p: Product, kind: "bought" | "smart" | "clone"): Vec {
  const full = (p as Product & { full?: { clone: Vec; smart: Vec } }).full;
  const base: Vec = full ? [...(kind === "smart" ? full.smart : full.clone)] : empty();
  const nut = kind === "bought" ? p.mmc.label : kind === "smart" ? p.smart.nut : p.clone.nut;
  for (const [k, short] of Object.entries(NUT_KEYS)) {
    const v = nut[k as keyof Nut];
    if (v != null) base[IDX[short as keyof typeof IDX]] = v;
  }
  return base;
}

export const MMC_KIND_LABEL = { bought: "MMC, bought", smart: "Home, LDL-smart", clone: "Home, MMC copy" } as const;

export function mmcFoods(): Food[] {
  return DATA.products.flatMap((p) => (["bought", "smart"] as const).map((k) => ({
    src: "mmc", ref: `${p.sku}:${k}`, name: p.name, brand: MMC_KIND_LABEL[k],
    per100: null, perServe: mmcServe(p, k), servings: [["1 serve", p.serving_g]] as Serving[],
    basis: k === "bought" ? `MMC label, checked ${p.mmc.checked}. Other nutrients estimated from the recipe.` : "Calibrated recipe, AFCD R3 (derived)",
    url: k === "bought" ? p.mmc.url : undefined,
  })));
}
export const mmcFood = (ref: string): Food | undefined => {
  const [sku, k] = ref.split(":");
  const p = BY_SKU[sku];
  return p ? mmcFoods().find((f) => f.ref === `${sku}:${k}`) : undefined;
};

// ---------- search ----------
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

/** Score a name against query words. All words must appear; earlier and whole-word matches rank higher; shorter names rank higher. */
export function score(name: string, q: string[]): number {
  const n = " " + norm(name) + " ";
  let s = 0;
  for (const w of q) {
    const i = n.indexOf(w);
    if (i < 0) return -1;
    s += 10 - Math.min(9, i / 4);
    if (n.includes(" " + w + " ") || n.includes(" " + w + "s ")) s += 6;
    else if (n.includes(" " + w)) s += 3;
  }
  // AUSNUT names lead with the food ("Egg, chicken, whole, boiled"); a match on the first term is worth more
  const first = n.trim().split(/[ ,]/)[0];
  if (q.some((w) => first === w || first === w + "s")) s += 8;
  else if (q.some((w) => first.startsWith(w))) s += 2;
  return s - n.length / 40;
}

export function terms(q: string): string[] {
  return norm(q).split(" ").filter((w) => w.length > 0).map((w) => (w.length > 3 && w.endsWith("s") ? w.slice(0, -1) : w));
}

export function toFood(db: FoodsDb, row: FoodsDb["foods"][number]): Food {
  const [id, name, deriv, v] = row;
  const src = id[0];
  return { src, ref: id, name, per100: v, servings: db.measures[id] || [], basis: db.sources[src]?.name || src,
    url: db.sources[src]?.url, deriv: db.derivation[deriv] };
}

export function customToFood(c: CustomFood): Food {
  return { src: c.src === "custom" ? "custom" : c.src, ref: c.id, name: c.name, brand: c.brand, per100: c.per100,
    servings: c.servings, basis: c.basis === "label" ? "Your label entry" : c.src === "off" ? "Open Food Facts" : c.src === "usda" ? "USDA FoodData Central" : "Your food", url: c.url };
}

export function search(db: FoodsDb | null, customs: CustomFood[], q: string, limit = 60): Food[] {
  const t = terms(q);
  if (!t.length) return [];
  const scored: [number, Food, number][] = []; // score, food, tier
  for (const c of customs) { const s = score(`${c.name} ${c.brand || ""}`, t); if (s >= 0) scored.push([s, customToFood(c), 0]); }
  for (const f of mmcFoods()) { const s = score(`${f.name} mmc my muscle chef`, t); if (s >= 0) scored.push([s, f, 1]); }
  if (db) for (const row of db.foods) { const s = score(row[1], t); if (s >= 0) scored.push([s, toFood(db, row), 2]); }
  scored.sort((a, b) => b[0] + (2 - b[2]) * 2 - (a[0] + (2 - a[2]) * 2));
  return scored.slice(0, limit).map((x) => x[1]);
}

/** Nutrients for an amount: grams for per-100 g foods, or number of serves for per-serve foods. */
export function amountVec(f: Food, grams: number | null, serves: number): Vec {
  if (f.per100 && grams != null) return scale(f.per100, grams / 100);
  if (f.perServe) return scale(f.perServe, serves);
  return empty();
}

export { KEYS, fromRecord };
