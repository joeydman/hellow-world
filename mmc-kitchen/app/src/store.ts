import { signal, effect } from "@preact/signals";
import type { Version } from "./data";
import type { WeekPlan } from "./logic/plan";

/** Personal state, kept on this device. JSON export and import is the backup. */
export type LogEntry = { id: string; date: string; sku: string; status: "cooked" | "eaten" | "skipped"; rating?: number; note?: string };
export type Settings = {
  proteinTarget: number; perSession: number; version: Version;
  wontEatSku: string[]; wontEatIng: string[]; sunStart: string; wedStart: string;
};
export type State = {
  v: 1;
  plans: Record<string, WeekPlan>;
  log: LogEntry[];
  ticks: Record<string, string[]>; // shopping list ticks per week and session
  settings: Settings;
};

export const DEFAULT_SETTINGS: Settings = {
  proteinTarget: 150, perSession: 2, version: "smart", wontEatSku: [], wontEatIng: [], sunStart: "10:00", wedStart: "17:30",
};
const KEY = "mmck-state-v1";

function load(): State {
  const blank: State = { v: 1, plans: {}, log: [], ticks: {}, settings: { ...DEFAULT_SETTINGS } };
  try {
    const s = localStorage.getItem(KEY);
    if (!s) return blank;
    const x = JSON.parse(s) as State;
    return { ...blank, ...x, settings: { ...DEFAULT_SETTINGS, ...(x.settings || {}) } };
  } catch {
    return blank;
  }
}

export const state = signal<State>(load());
effect(() => {
  try { localStorage.setItem(KEY, JSON.stringify(state.value)); } catch { /* private mode: keep in memory */ }
});

export function update(fn: (s: State) => void) {
  const copy = structuredClone(state.value);
  fn(copy);
  state.value = copy;
}

export function importState(text: string): string | null {
  try {
    const x = JSON.parse(text);
    if (!x || x.v !== 1 || typeof x.plans !== "object" || !Array.isArray(x.log)) return "That file is not a Joseph's Fitness Pal backup.";
    state.value = { ...x, settings: { ...DEFAULT_SETTINGS, ...(x.settings || {}) } };
    return null;
  } catch {
    return "That file could not be read.";
  }
}

export function ratings(log: LogEntry[]): Record<string, number> {
  const acc: Record<string, [number, number]> = {};
  for (const e of log) if (e.rating) { const a = (acc[e.sku] ||= [0, 0]); a[0] += e.rating; a[1] += 1; }
  return Object.fromEntries(Object.entries(acc).map(([k, [s, n]]) => [k, s / n]));
}

export const uid = () => Math.random().toString(36).slice(2, 10);

// ---------- the week being viewed ----------
import { weekStart, addDays } from "./logic/dates";
import { emptyPlan, autofill } from "./logic/plan";
import { BY_SKU, DATA } from "./data";

export const week = signal<string>(weekStart(new Date(Date.now() + 2 * 86400000))); // from Saturday, show next week
export const shiftWeek = (n: number) => { week.value = addDays(week.value, 7 * n); };
export const planFor = (w: string): WeekPlan => state.value.plans[w] || emptyPlan(w, state.value.settings.version);
export function setPlan(p: WeekPlan) { update((s) => { s.plans[p.week] = p; }); }

export function recentSkus(log: LogEntry[], today: string): Set<string> {
  const from = addDays(today, -14);
  return new Set(log.filter((e) => e.status !== "skipped" && e.date >= from).map((e) => e.sku));
}

export function fillWeek(w: string, seed = Date.now() % 100000) {
  const s = state.value;
  const p = autofill(w, DATA.products, {
    perSession: s.settings.perSession, version: planFor(w).version,
    wontEatSku: new Set(s.settings.wontEatSku), wontEatIng: new Set(s.settings.wontEatIng),
    ratings: ratings(s.log), recent: recentSkus(s.log, w), seed,
  });
  setPlan(p);
  return p;
}
export { BY_SKU };
