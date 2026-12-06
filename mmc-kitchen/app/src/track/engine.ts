/**
 * Tracker analytics. Pure functions, no storage, so every number here is testable.
 *
 * Method and sources (PLAN.md section 14):
 *  - Trend weight: exponentially weighted moving average of daily weigh-ins, 10% a day. Daily weighing
 *    supports weight control (Steinberg 2015, doi:10.1016/j.jand.2014.12.011).
 *  - Expenditure: mean logged intake minus the energy in the trend change over 28 days (energy balance,
 *    Hall and Chow 2011, doi:10.3945/ajcn.111.014399). 7,700 kcal per kg is a rough figure for mixed
 *    tissue (Thomas 2013, doi:10.1038/ijo.2013.51), so short windows are noisy and are blended with a prior.
 *  - Prior: Garmin total calories when synced, else Mifflin-St Jeor times an activity factor.
 *    Wrist devices misjudge energy use by 30% or more (Germini 2022, doi:10.2196/30791), so the prior
 *    gives way to your own intake and weight data as it builds.
 *  - Rate targets as a share of body weight a week (Helms 2014, doi:10.1186/1550-2783-11-20;
 *    Garthe 2011, IJSNEM 21(2):97-104).
 *  - Weekly check-in: one change at a time, calories by at most 200 kcal a day, or steps.
 */
import { IDX, KJ_PER_KCAL, sum, val, type Vec } from "./nutrients";

export const KCAL_PER_KG = 7700;
export const TREND_ALPHA = 0.1;
export const WINDOW_DAYS = 28;
export const MIN_KCAL_MEN = 1500;

// ---------- dates (local, YYYY-MM-DD) ----------
const D = (s: string) => new Date(s + "T00:00:00");
export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export const addDays = (s: string, n: number) => { const d = D(s); d.setDate(d.getDate() + n); return iso(d); };
export const daysBetween = (a: string, b: string) => Math.round((D(b).getTime() - D(a).getTime()) / 86400000);

// ---------- types ----------
export type Weigh = { date: string; kg: number; fat?: number | null; src?: "manual" | "garmin" };
export type Entry = {
  id: string; meal: number; name: string; brand?: string;
  src: string;            // mmc, a (AUSNUT), f (AFCD), off, usda, custom, quick, meal
  ref?: string;           // food id within its source, for recents and re-adding
  qty: number; unit: string; grams?: number | null;
  n: Vec;                 // nutrient snapshot for this entry as eaten
};
export type Day = { date: string; entries: Entry[]; water?: number; note?: string; complete?: boolean | null; exercise?: ExerciseEntry[] };
export type ExerciseEntry = { id: string; name: string; min: number; kcal: number; src: "manual" | "garmin"; ref?: string };
export type GarminDay = {
  date: string; total?: number | null; active?: number | null; bmr?: number | null; steps?: number | null;
  stepGoal?: number | null; rhr?: number | null; stress?: number | null; sleepMin?: number | null; sleepScore?: number | null;
  bodyBattery?: number | null; hrv?: number | null; intensityMin?: number | null; floors?: number | null; vo2?: number | null;
};
export type Profile = { sex: "m" | "f"; age: number; heightCm: number | null; activity: number };

export type Preset = "lose_075" | "lose_050" | "lose_025" | "recomp" | "maintain" | "gain_025";
export const PRESETS: Record<Preset, { label: string; pct: number; note: string }> = {
  lose_075: { label: "Lose 0.75% a week", pct: -0.75, note: "Faster loss. Upper end of what preserves muscle in trained people (Helms 2014)." },
  lose_050: { label: "Lose 0.5% a week", pct: -0.5, note: "Steady loss. Good balance of speed and keeping strength." },
  lose_025: { label: "Lose 0.25% a week", pct: -0.25, note: "Slow loss. Easiest to sustain, best for keeping training quality." },
  recomp: { label: "Recomposition", pct: -0.1, note: "Small deficit with high protein and lifting. Weight changes slowly, waist and strength tell the story." },
  maintain: { label: "Maintain", pct: 0, note: "Hold weight steady." },
  gain_025: { label: "Lean gain 0.25% a week", pct: 0.25, note: "Slow surplus to limit fat gain while building muscle." },
};

export type MacroPreset = "balanced" | "heart" | "lowcarb" | "highprotein";
export const MACRO_PRESETS: Record<MacroPreset, { label: string; fat: number; carb: number; satPct: number; note: string }> = {
  balanced: { label: "Balanced", fat: 0.3, carb: 0.45, satPct: 10, note: "Protein fixed by grams, fat about 30% of energy, carbohydrate the rest." },
  heart: { label: "Heart healthy", fat: 0.28, carb: 0.47, satPct: 7, note: "Saturated plus trans fat under 7% of energy, the level used in LDL-lowering trials and guidelines for raised LDL (Eckel 2013, AHA/ACC). Fibre 30 g or more." },
  lowcarb: { label: "Lower carb", fat: 0.4, carb: 0.26, satPct: 10, note: "Carbohydrate about 26% of energy, the usual definition of low carb (Feinman 2015). Not ketogenic. Keep fats mostly unsaturated, because a high saturated fat low-carb diet can raise LDL." },
  highprotein: { label: "High protein", fat: 0.3, carb: 0.4, satPct: 10, note: "Protein target applied first. Useful during a deficit." },
};

// ---------- intake ----------
export const dayVec = (d: Day | undefined): Vec => sum((d?.entries || []).map((e) => e.n));
export const dayKcal = (d: Day | undefined) => val(dayVec(d), "kj") / KJ_PER_KCAL;

/** A day counts toward the expenditure estimate if marked complete, or (if unmarked) is past and looks like a full day of eating. */
export function isComplete(d: Day | undefined, today: string): boolean {
  if (!d) return false;
  if (d.complete === true) return true;
  if (d.complete === false) return false;
  return d.date < today && d.entries.length >= 3 && dayKcal(d) >= 1200;
}

// ---------- trend weight ----------
export type TrendPoint = { date: string; kg: number | null; trend: number };

/** EWMA over calendar days. Missing days carry the trend; a gap of n days applies n steps at once toward the next weigh-in. */
export function trend(weights: Weigh[], alpha = TREND_ALPHA): TrendPoint[] {
  const w = [...weights].sort((a, b) => a.date.localeCompare(b.date));
  if (!w.length) return [];
  // one value per day (latest entry of the day wins)
  const by = new Map<string, number>();
  for (const x of w) by.set(x.date, x.kg);
  const dates = [...by.keys()];
  const out: TrendPoint[] = [];
  let t = by.get(dates[0])!;
  let prev = dates[0];
  out.push({ date: prev, kg: t, trend: t });
  for (const date of dates.slice(1)) {
    const n = daysBetween(prev, date);
    for (let i = 1; i < n; i++) out.push({ date: addDays(prev, i), kg: null, trend: t });
    const kg = by.get(date)!;
    t = t + (1 - Math.pow(1 - alpha, Math.max(1, n))) * (kg - t);
    out.push({ date, kg, trend: t });
    prev = date;
  }
  return out;
}

/** Least-squares slope in kg per day over points in [from, to]. */
export function slope(points: { date: string; v: number }[]): number | null {
  if (points.length < 2) return null;
  const x0 = points[0].date;
  const xs = points.map((p) => daysBetween(x0, p.date));
  const ys = points.map((p) => p.v);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0, den = 0;
  xs.forEach((x, i) => { num += (x - mx) * (ys[i] - my); den += (x - mx) ** 2; });
  return den === 0 ? null : num / den;
}

/** Rate of change in kg a week from the raw weigh-ins in a window (regression on raw values is less lagged than the EWMA). */
export function rate(weights: Weigh[], to: string, days: number): { kgWeek: number | null; n: number } {
  const from = addDays(to, -(days - 1));
  const pts = weights.filter((w) => w.date >= from && w.date <= to).map((w) => ({ date: w.date, v: w.kg }));
  const s = pts.length >= Math.max(4, Math.floor(days / 4)) ? slope(pts) : null;
  return { kgWeek: s == null ? null : s * 7, n: pts.length };
}

export function latestTrend(weights: Weigh[], on?: string): number | null {
  const t = trend(weights);
  if (!t.length) return null;
  if (!on) return t[t.length - 1].trend;
  const before = t.filter((p) => p.date <= on);
  return before.length ? before[before.length - 1].trend : null;
}

// ---------- expenditure ----------
export function mifflin(kg: number, p: Profile): number | null {
  if (!p.heightCm) return null;
  return 10 * kg + 6.25 * p.heightCm - 5 * p.age + (p.sex === "m" ? 5 : -161);
}

export type Expenditure = {
  kcal: number;            // the estimate the app uses
  observed: number | null; // from your intake and weight data alone
  prior: number;           // Garmin or formula
  priorSource: "garmin" | "formula" | "weight";
  confidence: number;      // 0 to 1, weight given to observed
  intakeDays: number; weighDays: number;
  meanIntake: number | null; kgWeek: number | null;
  notes: string[];
};

export function expenditure(days: Day[], weights: Weigh[], garmin: GarminDay[], profile: Profile, today: string, window = WINDOW_DAYS): Expenditure {
  const to = addDays(today, -1); // yesterday: today is still being logged
  const from = addDays(to, -(window - 1));
  const notes: string[] = [];
  const inWin = (d: string) => d >= from && d <= to;

  const complete = days.filter((d) => inWin(d.date) && isComplete(d, today));
  const meanIntake = complete.length ? complete.reduce((a, d) => a + dayKcal(d), 0) / complete.length : null;
  const ws = weights.filter((w) => inWin(w.date));
  const r = rate(weights, to, window);

  const kg = latestTrend(weights) ?? 80;
  const g = garmin.filter((x) => inWin(x.date) && x.total && x.total > 800);
  let prior: number, priorSource: Expenditure["priorSource"];
  if (g.length >= 7) {
    prior = g.reduce((a, x) => a + (x.total as number), 0) / g.length;
    priorSource = "garmin";
  } else {
    const m = mifflin(kg, profile);
    if (m) { prior = m * profile.activity; priorSource = "formula"; }
    else { prior = kg * 31; priorSource = "weight"; notes.push("Add your height in Goals for a better starting estimate."); }
  }

  let observed: number | null = null;
  if (meanIntake != null && r.kgWeek != null) observed = meanIntake - (r.kgWeek / 7) * KCAL_PER_KG;

  // Confidence grows with complete intake days and weigh-ins over the window (full at 21 of 28 and 16 of 28).
  const ci = Math.max(0, Math.min(1, (complete.length - 7) / 14));
  const cw = Math.max(0, Math.min(1, (ws.length - 4) / 12));
  let confidence = observed == null ? 0 : ci * cw;
  if (observed != null && (observed < 1200 || observed > 5000)) {
    confidence *= 0.25;
    notes.push("Your data gives an unlikely figure. Check for missed meals or a scale change.");
  }
  if (observed != null && Math.abs(observed - prior) > 800) notes.push("Your intake and weight data disagree with the starting estimate by a lot. Logging gaps are the usual cause.");
  if (complete.length < 21) notes.push(`${complete.length} of ${window} days logged as complete. The estimate firms up from 21.`);
  if (ws.length < 16) notes.push(`${ws.length} weigh-ins in ${window} days. Daily weighing gives the clearest trend.`);

  const kcal = observed == null ? prior : confidence * observed + (1 - confidence) * prior;
  return { kcal: Math.round(kcal), observed: observed == null ? null : Math.round(observed), prior: Math.round(prior), priorSource,
    confidence, intakeDays: complete.length, weighDays: ws.length, meanIntake: meanIntake == null ? null : Math.round(meanIntake),
    kgWeek: r.kgWeek, notes };
}

/** How far the watch is from what your intake and weight say, as a ratio (1.15 means the watch reads 15% high). */
export function watchBias(e: Expenditure): number | null {
  if (e.priorSource !== "garmin" || e.observed == null || e.confidence < 0.6) return null;
  return e.prior / e.observed;
}

// ---------- goals ----------
export type Goal = { preset: Preset; macro: MacroPreset; proteinG: number; stepGoal: number; exerciseCredit: 0 | 0.5 | 1; offset?: number };
export type Targets = {
  kcal: number; floorApplied: boolean; rateKgWeek: number;
  p: number; f: number; c: number; satMaxG: number; satPct: number; fibre: number; sodium: number; cholRef: number; transMaxG: number;
};

export function targets(goal: Goal, exp: number, kg: number, sex: Profile["sex"] = "m"): Targets {
  const rateKgWeek = (PRESETS[goal.preset].pct / 100) * kg;
  let kcal = exp + (rateKgWeek * KCAL_PER_KG) / 7;
  const floor = sex === "m" ? MIN_KCAL_MEN : 1200;
  const floorApplied = kcal < floor;
  if (floorApplied) kcal = floor;
  kcal = Math.round(kcal / 10) * 10;
  const m = MACRO_PRESETS[goal.macro];
  const p = goal.proteinG;
  const fat = Math.max(0.6 * kg, (kcal * m.fat) / 9); // fat floor about 0.6 g/kg for hormones and fat-soluble vitamins
  const c = Math.max(0, (kcal - p * 4 - fat * 9) / 4);
  return {
    kcal, floorApplied, rateKgWeek, p, f: Math.round(fat), c: Math.round(c),
    satPct: m.satPct, satMaxG: Math.round((kcal * m.satPct) / 100 / 9),
    transMaxG: Math.round(((kcal * 0.01) / 9) * 10) / 10, // WHO: trans fat under 1% of energy
    fibre: 30, sodium: 2000, cholRef: 300,
  };
}

/** Exercise calories added to today's budget. Only activity above your usual level counts, because the expenditure estimate already includes your usual training. */
export function exerciseAdjust(goal: Goal, today: GarminDay | undefined, garmin: GarminDay[], manualKcal: number): number {
  if (!goal.exerciseCredit) return 0;
  const act = garmin.filter((g) => g.active != null).slice(-28);
  const usual = act.length ? act.reduce((a, g) => a + (g.active as number), 0) / act.length : 0;
  const extra = Math.max(0, (today?.active ?? 0) - usual) + manualKcal;
  return Math.round(extra * goal.exerciseCredit);
}

// ---------- weekly check-in ----------
export type CheckIn = {
  status: "collecting" | "logging" | "on_track" | "too_fast" | "too_slow" | "wrong_way";
  headline: string; detail: string;
  kcalChange: number; stepsChange: number;
  actualKgWeek: number | null; goalKgWeek: number; adherence: number;
};

const round50 = (x: number) => Math.round(x / 50) * 50;

export function checkIn(days: Day[], weights: Weigh[], garmin: GarminDay[], goal: Goal, today: string): CheckIn {
  const kg = latestTrend(weights) ?? 0;
  const goalKgWeek = (PRESETS[goal.preset].pct / 100) * kg;
  const to = addDays(today, -1);
  const last7 = days.filter((d) => d.date > addDays(to, -7) && d.date <= to && isComplete(d, today)).length;
  const adherence = last7 / 7;
  const r = rate(weights, to, 21);
  const base = { kcalChange: 0, stepsChange: 0, actualKgWeek: r.kgWeek, goalKgWeek, adherence };
  const spanDays = weights.length ? daysBetween([...weights].sort((a, b) => a.date.localeCompare(b.date))[0].date, to) : 0;

  if (r.kgWeek == null || spanDays < 14) {
    return { ...base, status: "collecting", headline: "Keep logging and weighing in",
      detail: "Two to three weeks of daily weigh-ins are needed before the trend means anything. Water and gut content move the scale by 1 to 2 kg day to day." };
  }
  if (adherence < 5 / 7) {
    return { ...base, status: "logging", headline: "Log at least 5 full days this week, then decide",
      detail: "With gaps in the diary, a change in weight cannot be traced to intake. People under-report intake (Lichtman 1992), and missing days make it worse. No change to targets this week." };
  }
  const tol = Math.max(0.1, 0.0015 * kg); // about 0.15% of body weight a week
  const diff = r.kgWeek - goalKgWeek;
  if (Math.abs(diff) <= tol) {
    return { ...base, status: "on_track", headline: "On track. Change nothing",
      detail: `Trend ${fmtRate(r.kgWeek)} against a goal of ${fmtRate(goalKgWeek)}. Keep calories and steps where they are.` };
  }
  // energy gap implied by the miss, capped to one modest change
  let kcal = -round50(Math.max(-200, Math.min(200, (diff * KCAL_PER_KG) / 7)));
  if (kcal === 0) kcal = diff > 0 ? -50 : 50;
  const steps7 = garmin.filter((g) => g.date > addDays(to, -7) && g.date <= to && g.steps != null);
  const avgSteps = steps7.length ? steps7.reduce((a, g) => a + (g.steps as number), 0) / steps7.length : null;
  const wrongWay = goalKgWeek !== 0 && Math.sign(r.kgWeek) !== Math.sign(goalKgWeek) && Math.abs(r.kgWeek) > tol;

  if (diff > 0) {
    // gaining faster (or losing slower) than planned
    if (avgSteps != null && avgSteps < goal.stepGoal - 1500) {
      return { ...base, status: wrongWay ? "wrong_way" : "too_slow", stepsChange: 2000,
        headline: `Add about 2,000 steps a day, keep calories the same`,
        detail: `Trend ${fmtRate(r.kgWeek)} against a goal of ${fmtRate(goalKgWeek)}. Your steps averaged ${Math.round(avgSteps).toLocaleString("en-AU")} a day, below your ${goal.stepGoal.toLocaleString("en-AU")} goal. 2,000 steps burns roughly ${Math.round(kg * 0.5 * 1.5)} kcal for you (estimate). Walking costs little recovery, so it suits a lifting block.` };
    }
    return { ...base, status: wrongWay ? "wrong_way" : "too_slow", kcalChange: kcal,
      headline: `Eat about ${Math.abs(kcal)} kcal a day less`,
      detail: `Trend ${fmtRate(r.kgWeek)} against a goal of ${fmtRate(goalKgWeek)}. Take it from carbohydrate or fat, not protein. Recheck in a week.` };
  }
  return { ...base, status: "too_fast", kcalChange: kcal,
    headline: `Eat about ${Math.abs(kcal)} kcal a day more`,
    detail: `Trend ${fmtRate(r.kgWeek)} against a goal of ${fmtRate(goalKgWeek)}. ${goalKgWeek < 0 ? "Losing faster than planned risks muscle and training quality." : "Add it mostly as carbohydrate around training."} Recheck in a week.` };
}

export const fmtRate = (kgWeek: number) => `${kgWeek > 0 ? "+" : ""}${kgWeek.toFixed(2)} kg a week`;

// ---------- habits ----------
export type HabitWeek = {
  logged: number; protein: number; fibre: number; sat: number; sodium: number; steps: number; weighed: number; water: number;
  streak: number;
};

export function habits(days: Day[], weights: Weigh[], garmin: GarminDay[], t: Targets, goal: Goal, weekStart: string, today: string, waterGoal = 2500): HabitWeek {
  const end = addDays(weekStart, 6);
  const inW = (d: string) => d >= weekStart && d <= end && d <= today;
  const dw = days.filter((d) => inW(d.date) && d.entries.length);
  const hit = (fn: (v: Vec) => boolean) => dw.filter((d) => fn(dayVec(d))).length;
  const satTrans = (v: Vec) => val(v, "sf") + val(v, "tf");
  return {
    logged: dw.length,
    protein: hit((v) => val(v, "p") >= t.p * 0.95),
    fibre: hit((v) => val(v, "fb") >= t.fibre),
    sat: hit((v) => satTrans(v) <= t.satMaxG),
    sodium: hit((v) => v[IDX.na] != null && val(v, "na") <= t.sodium),
    steps: garmin.filter((g) => inW(g.date) && (g.steps ?? 0) >= goal.stepGoal).length,
    weighed: new Set(weights.filter((w) => inW(w.date)).map((w) => w.date)).size,
    water: days.filter((d) => inW(d.date) && (d.water ?? 0) >= waterGoal).length,
    streak: streak(days, today),
  };
}

/** Consecutive days with any food logged, ending today (or yesterday if today is empty so far). */
export function streak(days: Day[], today: string): number {
  const has = new Set(days.filter((d) => d.entries.length).map((d) => d.date));
  let d = has.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (has.has(d)) { n++; d = addDays(d, -1); }
  return n;
}

// ---------- gap closing (Discover) ----------
export type Gap = { key: "p" | "fb" | "sat" | "na" | "kcal"; label: string; amount: number; unit: string };

export function gaps(v: Vec, t: Targets): Gap[] {
  const out: Gap[] = [];
  const kc = val(v, "kj") / KJ_PER_KCAL;
  if (val(v, "p") < t.p) out.push({ key: "p", label: "Protein to go", amount: Math.round(t.p - val(v, "p")), unit: "g" });
  if (val(v, "fb") < t.fibre) out.push({ key: "fb", label: "Fibre to go", amount: Math.round(t.fibre - val(v, "fb")), unit: "g" });
  const st = val(v, "sf") + val(v, "tf");
  if (st > t.satMaxG) out.push({ key: "sat", label: "Saturated fat over", amount: Math.round(st - t.satMaxG), unit: "g" });
  if (val(v, "na") > t.sodium) out.push({ key: "na", label: "Sodium over", amount: Math.round(val(v, "na") - t.sodium), unit: "mg" });
  if (kc > t.kcal + 100) out.push({ key: "kcal", label: "Calories over", amount: Math.round(kc - t.kcal), unit: "kcal" });
  return out;
}
