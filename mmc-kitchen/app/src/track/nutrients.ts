/** Nutrient vectors: one number (or null when unknown) per key, in the order of the food database. */
export const KEYS = ["kj", "p", "f", "sf", "mf", "pf", "tf", "chol", "c", "s", "as", "fb", "na", "k", "ca", "fe", "alc", "caf", "o3"] as const;
export type Key = (typeof KEYS)[number];
export type Vec = (number | null)[];
export const IDX = Object.fromEntries(KEYS.map((k, i) => [k, i])) as Record<Key, number>;

export const LABEL: Record<Key, string> = {
  kj: "Energy", p: "Protein", f: "Fat", sf: "Saturated fat", mf: "Monounsaturated fat", pf: "Polyunsaturated fat",
  tf: "Trans fat", chol: "Cholesterol", c: "Carbohydrate", s: "Sugars", as: "Added sugars", fb: "Fibre", na: "Sodium",
  k: "Potassium", ca: "Calcium", fe: "Iron", alc: "Alcohol", caf: "Caffeine", o3: "Omega 3 (long chain)",
};
export const UNIT: Record<Key, string> = {
  kj: "kJ", p: "g", f: "g", sf: "g", mf: "g", pf: "g", tf: "g", chol: "mg", c: "g", s: "g", as: "g", fb: "g", na: "mg",
  k: "mg", ca: "mg", fe: "mg", alc: "g", caf: "mg", o3: "mg",
};

export const KJ_PER_KCAL = 4.184;
export const kcal = (kj: number | null | undefined) => (kj == null ? 0 : kj / KJ_PER_KCAL);

export const empty = (): Vec => KEYS.map(() => null);
export const get = (v: Vec, k: Key): number | null => v[IDX[k]] ?? null;
export const val = (v: Vec, k: Key): number => v[IDX[k]] ?? 0;

/** Scale a per-100 g vector to a gram amount. */
export function scale(v: Vec, factor: number): Vec {
  return v.map((x) => (x == null ? null : x * factor));
}

/** Add vectors. A nutrient stays null only when every input is null for it. */
export function sum(vs: Vec[]): Vec {
  const out = empty();
  for (const v of vs) v.forEach((x, i) => { if (x != null) out[i] = (out[i] ?? 0) + x; });
  return out;
}

/** Share of items with a known value, for "this total may be incomplete" notes. */
export function coverage(vs: Vec[], k: Key): number {
  if (!vs.length) return 1;
  return vs.filter((v) => v[IDX[k]] != null).length / vs.length;
}

/** Energy from macros when a source gives no energy (Atwater: 17 kJ/g protein and carbs, 37 fat, 29 alcohol, 8 fibre). */
export function energyFromMacros(p: number, f: number, c: number, fb = 0, alc = 0): number {
  return 17 * p + 37 * f + 17 * c + 8 * fb + 29 * alc;
}

export function fromRecord(r: Partial<Record<Key, number | null>>): Vec {
  return KEYS.map((k) => (r[k] == null || Number.isNaN(r[k]) ? null : (r[k] as number)));
}
