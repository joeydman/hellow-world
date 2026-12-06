/** Live view model: today's date, expenditure, targets and per-day totals, recomputed when data changes. */
import { computed, signal } from "@preact/signals";
import { dailyWeights, dayList, dayOf, garmin, garminList, tset } from "./db";
import { dayVec, exerciseAdjust, expenditure, iso, latestTrend, targets } from "./engine";
import { KJ_PER_KCAL, val } from "./nutrients";
import { BY_SKU } from "../data";
import { planFor } from "../store";
import { weekStart } from "../logic/dates";
import { mmcServe } from "./foods";

export const today = signal(iso(new Date()));
if (typeof document !== "undefined") {
  const tick = () => { const t = iso(new Date()); if (t !== today.value) today.value = t; };
  document.addEventListener("visibilitychange", tick);
  setInterval(tick, 60000);
}

export const MEALS = ["Breakfast", "Lunch", "Dinner", "Snacks"];
export const defaultMeal = () => { const h = new Date().getHours(); return h < 11 ? 0 : h < 15 ? 1 : h < 17 ? 3 : h < 21 ? 2 : 3; };

export const model = computed(() => {
  const s = tset.value;
  const exp = expenditure(dayList.value, dailyWeights.value, garminList.value, s.profile, today.value);
  const trendKg = latestTrend(dailyWeights.value);
  const kg = trendKg ?? 83;
  // A manual check-in change only applies while the estimate still leans on the prior.
  // Once your own data drives it, the target already tracks what you burn, and a stacked offset would double count.
  const offset = exp.confidence < 0.6 ? s.goal.offset || 0 : 0;
  const t = targets(s.goal, exp.kcal + offset, kg, s.profile.sex);
  return { exp, kg, trendKg, t, offset, offsetDropped: !!s.goal.offset && offset === 0 };
});

export function dayModel(date: string) {
  const d = dayOf(date);
  const v = dayVec(d);
  const food = val(v, "kj") / KJ_PER_KCAL;
  const g = garmin.value[date];
  const manual = (d.exercise || []).filter((x) => x.src === "manual").reduce((a, x) => a + x.kcal, 0);
  const before = garminList.value.filter((x) => x.date < date);
  const exercise = exerciseAdjust(tset.value.goal, g, before, manual);
  const goal = model.value.t.kcal;
  return { d, v, food, exercise, goal, remaining: goal - food + exercise, garmin: g, burned: (g?.active ?? 0) + manual };
}

/** Energy in the chosen unit. */
export const E = (kcal: number) => (tset.value.unit === "kJ" ? Math.round(kcal * KJ_PER_KCAL) : Math.round(kcal)).toLocaleString("en-AU");
export const EU = () => tset.value.unit;

/** Planned MMC meals for a date from the Kitchen plan (lunch, dinner). */
export function plannedFor(date: string): { meal: number; sku: string; name: string; kind: "smart" | "clone" }[] {
  const d = new Date(date + "T00:00:00");
  const w = weekStart(d);
  const plan = planFor(w);
  const di = (d.getDay() + 6) % 7;
  const out: { meal: number; sku: string; name: string; kind: "smart" | "clone" }[] = [];
  [0, 1].forEach((k) => {
    const sku = plan.slots[di * 2 + k];
    if (sku && BY_SKU[sku]) out.push({ meal: k === 0 ? 1 : 2, sku, name: BY_SKU[sku].name, kind: plan.version });
  });
  return out;
}

export function planEntryVec(sku: string, kind: "smart" | "clone" | "bought") {
  return mmcServe(BY_SKU[sku], kind);
}

export const toast = signal<string | null>(null);
let tt: ReturnType<typeof setTimeout> | undefined;
export function say(msg: string) { toast.value = msg; clearTimeout(tt); tt = setTimeout(() => (toast.value = null), 2200); }
