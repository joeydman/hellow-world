import type { Nut, Product, Version } from "../data";
import { nut } from "../data";

export const SLOTS = 14; // Monday lunch, Monday dinner, ... Sunday dinner
export type Session = "sun" | "wed";
export const SESSION_LABEL: Record<Session, string> = { sun: "Sunday cook", wed: "Wednesday cook" };

export type WeekPlan = { week: string; slots: (string | null)[]; version: Version };

export const slotDay = (i: number) => Math.floor(i / 2);
export const slotMeal = (i: number) => (i % 2 === 0 ? "Lunch" : "Dinner");
/** Sunday (the day before the week starts) covers Monday to Wednesday. Wednesday evening covers Thursday to Sunday. */
export const sessionOf = (i: number): Session => (slotDay(i) <= 2 ? "sun" : "wed");
export const sessionSlots = (s: Session) => [...Array(SLOTS).keys()].filter((i) => sessionOf(i) === s);
/** Whole days between cooking and eating. Sunday cook: Monday is day 1. Wednesday cook: Thursday is day 1. */
export const daysAfterCook = (i: number) => (sessionOf(i) === "sun" ? slotDay(i) + 1 : slotDay(i) - 2);

export type Storage = "fridge" | "freeze" | "too_long";
export function storage(p: Product, i: number): Storage {
  if (daysAfterCook(i) <= p.fridge_days) return "fridge";
  return p.freezer_months > 0 ? "freeze" : "too_long";
}

export function emptyPlan(week: string, version: Version = "smart"): WeekPlan {
  return { week, slots: Array(SLOTS).fill(null), version };
}

export function portions(plan: WeekPlan, s: Session | "all"): Map<string, number> {
  const m = new Map<string, number>();
  plan.slots.forEach((sku, i) => {
    if (sku && (s === "all" || sessionOf(i) === s)) m.set(sku, (m.get(sku) || 0) + 1);
  });
  return m;
}

const KEYS: (keyof Nut)[] = ["energy_kj", "protein_g", "fat_g", "sat_fat_g", "carbs_g", "sugars_g", "fibre_g", "sodium_mg"];
export function sumNut(items: Nut[]): Nut {
  const out = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<keyof Nut, number>;
  for (const n of items) for (const k of KEYS) out[k] += n[k] || 0;
  return out;
}

export function dayNut(plan: WeekPlan, day: number, by: Record<string, Product>, v: Version | "mmc"): Nut {
  const items: Nut[] = [];
  for (const i of [day * 2, day * 2 + 1]) {
    const p = plan.slots[i] && by[plan.slots[i]!];
    if (p) items.push(v === "mmc" ? p.mmc.label : nut(p, v));
  }
  return sumNut(items);
}

export function weekNut(plan: WeekPlan, by: Record<string, Product>, v: Version | "mmc"): { total: Nut; meals: number } {
  const items: Nut[] = [];
  for (const sku of plan.slots) if (sku && by[sku]) items.push(v === "mmc" ? by[sku].mmc.label : nut(by[sku], v));
  return { total: sumNut(items), meals: items.length };
}

/** What the planned meals would cost bought from MMC at the listed single price (checked), no offers applied. */
export function mmcCost(plan: WeekPlan, by: Record<string, Product>): number {
  return plan.slots.reduce((a, sku) => a + (sku && by[sku] ? by[sku].mmc.price_serve : 0), 0);
}

// ---------- automatic fill ----------

export type FillOptions = {
  perSession: number;
  wontEatSku: Set<string>;
  wontEatIng: Set<string>;
  ratings: Record<string, number>; // average 1 to 5 from the meal log
  recent: Set<string>; // cooked in the last 14 days
  seed: number;
  version: Version;
};

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

export function score(p: Product, o: FillOptions, r: () => number): number {
  const n = nut(p, o.version);
  const rating = o.ratings[p.sku] ?? 3;
  return rating * 10 + Math.min(n.protein_g || 0, 60) / 3 - (n.sat_fat_g || 0) + (n.fibre_g || 0) * 0.5
    - (o.recent.has(p.sku) ? 15 : 0) + r() * 6;
}

export function eligible(p: Product, o: FillOptions): boolean {
  if (!p.main || o.wontEatSku.has(p.sku)) return false;
  return !(o.version === "smart" ? p.smart.ing : p.clone.ing).some(([id]) => o.wontEatIng.has(id));
}

export function autofill(week: string, products: Product[], o: FillOptions): WeekPlan {
  const r = rng(o.seed);
  const pool = products.filter((p) => eligible(p, o)).map((p) => ({ p, s: score(p, o, r) }));
  pool.sort((a, b) => b.s - a.s);
  const plan = emptyPlan(week, o.version);
  const used = new Set<string>();
  for (const s of ["sun", "wed"] as Session[]) {
    const slots = sessionSlots(s);
    const maxDays = Math.max(...slots.map(daysAfterCook));
    const families = new Set<string>();
    const chosen: Product[] = [];
    for (const { p } of pool) {
      if (chosen.length >= o.perSession) break;
      if (used.has(p.sku) || families.has(p.family)) continue;
      // The last meal of the session has to keep in the fridge or freeze.
      if (p.fridge_days < maxDays && p.freezer_months === 0) continue;
      chosen.push(p);
      used.add(p.sku);
      families.add(p.family);
    }
    if (!chosen.length) continue;
    slots.forEach((i, k) => (plan.slots[i] = chosen[k % chosen.length].sku));
  }
  return plan;
}
