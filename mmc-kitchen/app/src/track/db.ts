/**
 * Tracker storage. Diary, weights, Garmin days, custom foods and saved meals live in IndexedDB on this device
 * (larger and sturdier than localStorage). Settings stay in localStorage. Everything is in the JSON backup.
 */
import { signal, computed, effect } from "@preact/signals";
import type { Day, Entry, GarminDay, Goal, Profile, Weigh } from "./engine";
import type { Vec } from "./nutrients";

export type Serving = [label: string, grams: number];
export type CustomFood = {
  id: string; name: string; brand?: string; barcode?: string;
  per100: Vec;               // per 100 g (or 100 mL)
  servings: Serving[];       // first one is the default
  src: "custom" | "off" | "usda"; ref?: string; checked?: string; url?: string;
  basis?: "label" | "database";
};
export type SavedMeal = { id: string; name: string; entries: Entry[] };

export type TrackSettings = {
  profile: Profile; goal: Goal; waterGoal: number;
  onlineLookup: boolean; usdaKey: string;
  garmin: { key: string; lastSync: string | null; auto: boolean };
  setupDone: boolean; lastCheckIn: string | null; unit: "kcal" | "kJ";
  name: string; theme: "dark" | "light" | "system";
  /** Share of the daily goal per meal: breakfast, lunch, dinner, snacks. */
  mealSplit: [number, number, number, number];
  reminders: { weigh: string | null; log: string | null; backupDays: number };
  lastBackup: string | null;
  /** Nutrient tiles on the dashboard, chosen by you (nutrient keys). */
  tiles: string[];
};
export const DEFAULT_TRACK: TrackSettings = {
  profile: { sex: "m", age: 30, heightCm: null, activity: 1.55 },
  goal: { preset: "recomp", macro: "heart", proteinG: 150, stepGoal: 8000, exerciseCredit: 0, offset: 0 },
  waterGoal: 2500, onlineLookup: true, usdaKey: "",
  garmin: { key: "", lastSync: null, auto: true },
  setupDone: false, lastCheckIn: null, unit: "kcal",
  name: "Joseph", theme: "dark", mealSplit: [0.25, 0.35, 0.3, 0.1],
  reminders: { weigh: null, log: null, backupDays: 14 }, lastBackup: null, tiles: ["sf", "fb", "na", "chol"],
};

const SKEY = "mmck-track-v1";
function loadSettings(): TrackSettings {
  try {
    const x = JSON.parse(localStorage.getItem(SKEY) || "null");
    if (!x) return structuredClone(DEFAULT_TRACK);
    return { ...DEFAULT_TRACK, ...x, profile: { ...DEFAULT_TRACK.profile, ...x.profile }, goal: { ...DEFAULT_TRACK.goal, ...x.goal },
      garmin: { ...DEFAULT_TRACK.garmin, ...x.garmin }, reminders: { ...DEFAULT_TRACK.reminders, ...x.reminders } };
  } catch { return structuredClone(DEFAULT_TRACK); }
}
export const tset = signal<TrackSettings>(typeof localStorage === "undefined" ? structuredClone(DEFAULT_TRACK) : loadSettings());
if (typeof localStorage !== "undefined") effect(() => { try { localStorage.setItem(SKEY, JSON.stringify(tset.value)); } catch { /* ignore */ } });
if (typeof document !== "undefined") effect(() => {
  const th = tset.value.theme;
  const dark = th === "dark" || (th === "system" && typeof matchMedia !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
});
export function setT(fn: (s: TrackSettings) => void) { const c = structuredClone(tset.value); fn(c); tset.value = c; }

// ---------- IndexedDB-backed collections ----------
export const days = signal<Record<string, Day>>({});
export const weights = signal<Weigh[]>([]);
export const garmin = signal<Record<string, GarminDay>>({});
export const garminRaw = signal<Record<string, unknown>>({});
export const custom = signal<CustomFood[]>([]);
export const meals = signal<SavedMeal[]>([]);
export const ready = signal(false);

const COLL = { days, weights, garmin, garminRaw, custom, meals } as const;
type CollKey = keyof typeof COLL;

type KV = { get: (k: string) => Promise<unknown>; set: (k: string, v: unknown) => Promise<void> };
let kv: KV | null = null;
async function store(): Promise<KV | null> {
  if (kv) return kv;
  if (typeof indexedDB === "undefined") return null;
  const m = await import("idb-keyval");
  const s = m.createStore("mmck-track", "kv");
  kv = { get: (k) => m.get(k, s), set: (k, v) => m.set(k, v, s) };
  return kv;
}

export async function loadAll() {
  try {
    const s = await store();
    if (s) {
      for (const k of Object.keys(COLL) as CollKey[]) {
        const v = await s.get(k);
        if (v != null) (COLL[k] as { value: unknown }).value = v;
      }
    }
  } catch (e) {
    console.warn("Tracker storage unavailable", e);
  }
  ready.value = true;
}

async function save(k: CollKey) {
  try { const s = await store(); await s?.set(k, (COLL[k] as { value: unknown }).value); } catch (e) { console.warn("save failed", k, e); }
}

function mut<K extends CollKey>(k: K, fn: (v: (typeof COLL)[K]["value"]) => void) {
  const sig = COLL[k] as { value: unknown };
  const c = structuredClone(sig.value) as (typeof COLL)[K]["value"];
  fn(c);
  sig.value = c;
  void save(k);
}

// ---------- diary ----------
export const blankDay = (date: string): Day => ({ date, entries: [] });
export const dayOf = (date: string): Day => days.value[date] || blankDay(date);
export const dayList = computed(() => Object.values(days.value).sort((a, b) => a.date.localeCompare(b.date)));

export function editDay(date: string, fn: (d: Day) => void) {
  mut("days", (all) => { const d = all[date] || blankDay(date); fn(d); all[date] = d; });
}
export const addEntries = (date: string, es: Entry[]) => editDay(date, (d) => { d.entries.push(...es); });
export const removeEntry = (date: string, id: string) => editDay(date, (d) => { d.entries = d.entries.filter((e) => e.id !== id); });
export const replaceEntry = (date: string, e: Entry) => editDay(date, (d) => { d.entries = d.entries.map((x) => (x.id === e.id ? e : x)); });

export function copyMeal(from: string, meal: number | null, to: string, toMeal?: number) {
  const src = dayOf(from).entries.filter((e) => meal == null || e.meal === meal);
  addEntries(to, src.map((e) => ({ ...structuredClone(e), id: rid(), meal: toMeal ?? e.meal })));
  return src.length;
}

/** Bulk import (MyFitnessPal history). Replaces earlier imports for the same dates; keeps your own entries. */
export function importHistory(next: Record<string, Day>, ws: Weigh[]) {
  days.value = next; void save("days");
  if (ws.length) mut("weights", (cur) => {
    const key = (w: Weigh) => `${w.date}|${w.src || "manual"}`;
    const by = new Map(cur.map((w) => [key(w), w] as const));
    for (const w of ws) if (!by.has(key(w))) by.set(key(w), w); // never overwrite a weight you entered here
    cur.splice(0, cur.length, ...[...by.values()].sort((a, b) => a.date.localeCompare(b.date)));
  });
}

// ---------- weights ----------
export function setWeight(w: Weigh) {
  mut("weights", (ws) => {
    const i = ws.findIndex((x) => x.date === w.date && (x.src || "manual") === (w.src || "manual"));
    if (i >= 0) ws[i] = w; else ws.push(w);
    ws.sort((a, b) => a.date.localeCompare(b.date));
  });
}
export const removeWeight = (date: string, src: Weigh["src"] = "manual") => mut("weights", (ws) => {
  const i = ws.findIndex((x) => x.date === date && (x.src || "manual") === src); if (i >= 0) ws.splice(i, 1);
});

/** One weight a day for the analytics: a manual entry wins over a Garmin scale entry on the same day. */
export const dailyWeights = computed<Weigh[]>(() => {
  const by = new Map<string, Weigh>();
  for (const w of weights.value) { const cur = by.get(w.date); if (!cur || (cur.src === "garmin" && w.src !== "garmin")) by.set(w.date, w); }
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date));
});

// ---------- Garmin ----------
export function putGarmin(list: GarminDay[], raw?: Record<string, unknown>) {
  mut("garmin", (g) => { for (const d of list) g[d.date] = { ...(g[d.date] || {}), ...d }; });
  if (raw) mut("garminRaw", (r) => { Object.assign(r, raw); });
}
export const garminList = computed(() => Object.values(garmin.value).sort((a, b) => a.date.localeCompare(b.date)));

// ---------- custom foods and meals ----------
export function saveCustom(f: CustomFood) {
  mut("custom", (cs) => { const i = cs.findIndex((x) => x.id === f.id); if (i >= 0) cs[i] = f; else cs.unshift(f); });
}
export const deleteCustom = (id: string) => mut("custom", (cs) => { const i = cs.findIndex((x) => x.id === id); if (i >= 0) cs.splice(i, 1); });
export const byBarcode = (code: string) => custom.value.find((c) => c.barcode === code);
export function saveMeal(m: SavedMeal) { mut("meals", (ms) => { const i = ms.findIndex((x) => x.id === m.id); if (i >= 0) ms[i] = m; else ms.unshift(m); }); }
export const deleteMeal = (id: string) => mut("meals", (ms) => { const i = ms.findIndex((x) => x.id === id); if (i >= 0) ms.splice(i, 1); });

// ---------- recents and frequents ----------
export type Recent = { key: string; e: Entry; count: number; last: string };
export const recents = computed<Recent[]>(() => {
  const m = new Map<string, Recent>();
  for (const d of dayList.value) for (const e of d.entries) {
    if (e.src === "quick") continue;
    const key = `${e.src}:${e.ref || e.name}`;
    const r = m.get(key);
    if (r) { r.count++; if (d.date >= r.last) { r.last = d.date; r.e = e; } } else m.set(key, { key, e, count: 1, last: d.date });
  }
  return [...m.values()];
});

export const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-3);

// ---------- backup ----------
export function exportTrack() {
  const { garmin: g, ...rest } = tset.value;
  return { settings: { ...rest, garmin: { ...g, key: "" } }, // the Garmin key never leaves the device
    days: days.value, weights: weights.value, garmin: garmin.value, custom: custom.value, meals: meals.value };
}
export function importTrack(x: ReturnType<typeof exportTrack> | undefined) {
  if (!x) return;
  const key = tset.value.garmin.key;
  if (x.settings) tset.value = { ...DEFAULT_TRACK, ...x.settings, garmin: { ...DEFAULT_TRACK.garmin, ...x.settings.garmin, key } } as TrackSettings;
  days.value = x.days || {}; weights.value = x.weights || []; garmin.value = x.garmin || {};
  custom.value = x.custom || []; meals.value = x.meals || [];
  for (const k of ["days", "weights", "garmin", "custom", "meals"] as CollKey[]) void save(k);
}
