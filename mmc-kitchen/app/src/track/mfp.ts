/**
 * Import the CSV files from a MyFitnessPal data export (Settings, Export data, sent by email):
 * Nutrition Summary (one row per meal per day), Measurement Summary (weight) and Exercise Summary.
 * Header names are matched loosely because MyFitnessPal has changed them over the years.
 */
import type { Day, Entry, ExerciseEntry, Weigh } from "./engine";
import { empty, IDX, type Vec } from "./nutrients";

export function parseCSV(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) {
      if (ch === '"' && t[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && t[i + 1] === "\n") i++;
      row.push(cell); cell = "";
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const norm = (s: string) => s.toLowerCase().replace(/\(.*?\)/g, "").replace(/[^a-z]+/g, " ").trim();

/** Column index for the first header that matches any of the names. */
function col(header: string[], ...names: string[]): number {
  const h = header.map(norm);
  for (const n of names) { const i = h.indexOf(n); if (i >= 0) return i; }
  for (const n of names) { const i = h.findIndex((x) => x.startsWith(n)); if (i >= 0) return i; }
  return -1;
}

const num = (s: string | undefined): number | null => {
  if (s == null) return null;
  const x = parseFloat(s.replace(/,/g, ""));
  return Number.isFinite(x) ? x : null;
};

/** Dates as YYYY-MM-DD. MyFitnessPal uses ISO; older exports and spreadsheets may give D/M/YYYY. */
export function isoDate(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`; // Australian day first
  return null;
}

const MEAL: Record<string, number> = { breakfast: 0, lunch: 1, dinner: 2, snacks: 3, snack: 3 };

export type MfpKind = "nutrition" | "weight" | "exercise" | "unknown";
export function kindOf(header: string[]): MfpKind {
  if (col(header, "meal") >= 0 && col(header, "calories") >= 0) return "nutrition";
  if (col(header, "exercise calories", "exercise") >= 0) return "exercise";
  if (col(header, "weight", "body weight") >= 0) return "weight";
  return "unknown";
}

export type MfpResult = { kind: MfpKind; entries: Record<string, Entry[]>; weights: Weigh[]; exercise: Record<string, ExerciseEntry[]>; rows: number; skipped: number };

export function parseMfp(text: string, opts: { lb?: boolean } = {}): MfpResult {
  const rows = parseCSV(text);
  const out: MfpResult = { kind: "unknown", entries: {}, weights: [], exercise: {}, rows: 0, skipped: 0 };
  if (rows.length < 2) return out;
  const [h, ...body] = rows;
  out.kind = kindOf(h);
  const iDate = col(h, "date");
  if (iDate < 0) { out.kind = "unknown"; return out; }
  if (out.kind === "nutrition") {
    const c = {
      meal: col(h, "meal"), kcal: col(h, "calories"), f: col(h, "fat"), sf: col(h, "saturated fat"), pf: col(h, "polyunsaturated fat"),
      mf: col(h, "monounsaturated fat"), tf: col(h, "trans fat"), chol: col(h, "cholesterol"), na: col(h, "sodium"), k: col(h, "potassium"),
      c: col(h, "carbohydrates", "carbs"), fb: col(h, "fiber", "fibre"), s: col(h, "sugar", "sugars"), p: col(h, "protein"), note: col(h, "note"),
    };
    body.forEach((r, n) => {
      const d = isoDate(r[iDate] || "");
      const kcal = num(r[c.kcal]);
      if (!d || kcal == null) { out.skipped++; return; }
      const v: Vec = empty();
      v[IDX.kj] = Math.round(kcal * 4.184 * 10) / 10;
      const set = (k: keyof typeof IDX, i: number) => { if (i >= 0) { const x = num(r[i]); if (x != null) v[IDX[k]] = x; } };
      set("p", c.p); set("f", c.f); set("sf", c.sf); set("pf", c.pf); set("mf", c.mf); set("tf", c.tf); set("chol", c.chol);
      set("na", c.na); set("k", c.k); set("c", c.c); set("fb", c.fb); set("s", c.s);
      const mealName = (r[c.meal] || "").trim();
      const meal = MEAL[mealName.toLowerCase()] ?? 3;
      (out.entries[d] ||= []).push({
        id: `mfp-${d}-${n}`, meal, name: `${mealName || "Meal"} total`, brand: "MyFitnessPal import",
        src: "mfp", qty: 1, unit: "meal", n: v,
      });
      out.rows++;
    });
  } else if (out.kind === "weight") {
    const iW = col(h, "weight", "body weight");
    for (const r of body) {
      const d = isoDate(r[iDate] || ""); const w = num(r[iW]);
      if (!d || w == null || w <= 0) { out.skipped++; continue; }
      const kg = opts.lb ? w * 0.45359237 : w;
      out.weights.push({ date: d, kg: Math.round(kg * 10) / 10, src: "manual" });
      out.rows++;
    }
  } else if (out.kind === "exercise") {
    const iN = col(h, "exercise"), iK = col(h, "exercise calories", "calories"), iM = col(h, "exercise minutes", "minutes");
    body.forEach((r, n) => {
      const d = isoDate(r[iDate] || ""); const k = num(r[iK]);
      if (!d || k == null) { out.skipped++; return; }
      (out.exercise[d] ||= []).push({ id: `mfp-x-${d}-${n}`, name: (r[iN] || "Exercise").trim(), min: num(r[iM]) ?? 0, kcal: k, src: "manual", ref: "mfp" });
      out.rows++;
    });
  }
  return out;
}

/** Merge into existing days. Earlier MyFitnessPal imports for the same date are replaced, your own entries are kept. */
export function mergeMfp(days: Record<string, Day>, r: MfpResult): Record<string, Day> {
  const next = { ...days };
  for (const [d, es] of Object.entries(r.entries)) {
    const cur = next[d] || { date: d, entries: [] };
    next[d] = { ...cur, entries: [...cur.entries.filter((e) => e.src !== "mfp"), ...es] };
  }
  for (const [d, xs] of Object.entries(r.exercise)) {
    const cur = next[d] || { date: d, entries: [] };
    next[d] = { ...cur, exercise: [...(cur.exercise || []).filter((e) => e.ref !== "mfp"), ...xs] };
  }
  return next;
}
