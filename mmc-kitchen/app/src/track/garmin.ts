/**
 * Garmin Connect Personal API sync (https://github.com/garmin/connect-personal-api-python).
 * Your API key turns into a short-lived token; the token reads your own daily summaries, weight, workouts,
 * sleep and HRV. Runs through native HTTP in the Android app (the API does not allow browser calls).
 * Requests are spaced one a second. Field names are mapped defensively, and the raw replies are kept so
 * anything the mapping misses can be checked under Progress, Garmin, Raw data.
 */
import { editDay, putGarmin, setT, setWeight, tset } from "./db";
import { addDays, type ExerciseEntry, type GarminDay } from "./engine";
import { IS_ANDROID } from "./native";

export const BASE = "https://personal.connectapi.garmin.com";
const TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const TKEY = "mmck-garmin-token";

type Resp = { status: number; data: unknown };
export type Transport = {
  post: (url: string, headers: Record<string, string>) => Promise<Resp>;
  get: (url: string, headers: Record<string, string>) => Promise<Resp>;
  wait: (ms: number) => Promise<void>;
};

async function nativeTransport(): Promise<Transport> {
  const { CapacitorHttp } = await import("@capacitor/core");
  const conv = (r: { status: number; data: unknown }) => ({ status: r.status, data: typeof r.data === "string" ? tryJson(r.data) : r.data });
  return {
    post: async (url, headers) => conv(await CapacitorHttp.post({ url, headers, data: "", responseType: "text", connectTimeout: 15000, readTimeout: 30000 })),
    get: async (url, headers) => conv(await CapacitorHttp.get({ url, headers, connectTimeout: 15000, readTimeout: 30000 })),
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
  };
}
const tryJson = (s: string) => { try { return JSON.parse(s); } catch { return s; } };

// ---------- token ----------
export function jwtExp(jwt: string): number | null {
  try {
    const p = jwt.split(".")[1];
    const json = JSON.parse(atob(p.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(p.length / 4) * 4, "=")));
    return typeof json.exp === "number" ? json.exp * 1000 : null;
  } catch { return null; }
}

async function token(t: Transport, key: string, force = false): Promise<string> {
  if (!force) {
    try {
      const c = JSON.parse(localStorage.getItem(TKEY) || "null");
      if (c && c.jwt && c.exp - Date.now() > 3600000) return c.jwt;
    } catch { /* fetch a new one */ }
  }
  const r = await t.post(BASE + TOKEN_PATH, { Accept: "*/*", Authorization: `ApiKey ${key.trim()}` });
  if (r.status === 401 || r.status === 403) throw new GarminError("Garmin did not accept the API key. Check it in Garmin Connect, Settings, Personal API.", r.status);
  if (r.status >= 400) throw new GarminError(`Garmin token request failed (${r.status}).`, r.status);
  const jwt = (typeof r.data === "string" ? r.data : (r.data as { token?: string; access_token?: string })?.token || (r.data as { access_token?: string })?.access_token || "").trim().replace(/^"|"$/g, "");
  if (!jwt.includes(".")) throw new GarminError("Garmin returned an unexpected token reply.", r.status);
  const exp = jwtExp(jwt) ?? Date.now() + 3600000 * 2;
  try { localStorage.setItem(TKEY, JSON.stringify({ jwt, exp })); } catch { /* memory only */ }
  return jwt;
}
export const forgetToken = () => { try { localStorage.removeItem(TKEY); } catch { /* ignore */ } };

export class GarminError extends Error { constructor(msg: string, public status = 0) { super(msg); } }

// ---------- defensive mapping ----------
const DATE_KEYS = ["calendarDate", "summaryDate", "date", "startDate", "calendarDateTime", "startTimeLocal"];
const isDate = (v: unknown) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

/** Every object in a reply that carries a date, with that date. */
export function dated(x: unknown, out: { date: string; o: Record<string, unknown> }[] = [], depth = 0): { date: string; o: Record<string, unknown> }[] {
  if (depth > 6 || x == null) return out;
  if (Array.isArray(x)) { for (const y of x) dated(y, out, depth + 1); return out; }
  if (typeof x === "object") {
    const o = x as Record<string, unknown>;
    const k = DATE_KEYS.find((k) => isDate(o[k]));
    if (k) out.push({ date: (o[k] as string).slice(0, 10), o });
    for (const v of Object.values(o)) if (v && typeof v === "object") dated(v, out, depth + 1);
  }
  return out;
}

/** First numeric value under any of the names, searching nested objects a few levels down. */
export function pick(o: unknown, names: string[], depth = 0): number | null {
  if (!o || typeof o !== "object" || depth > 3) return null;
  const rec = o as Record<string, unknown>;
  for (const n of names) {
    const v = rec[n];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (v && typeof v === "object" && typeof (v as { value?: unknown }).value === "number") return (v as { value: number }).value;
  }
  for (const v of Object.values(rec)) if (v && typeof v === "object" && !Array.isArray(v)) { const r = pick(v, names, depth + 1); if (r != null) return r; }
  return null;
}

export function mapDaily(reply: unknown): GarminDay[] {
  const by = new Map<string, GarminDay>();
  for (const { date, o } of dated(reply)) {
    const g: GarminDay = by.get(date) || { date };
    const set = (k: keyof GarminDay, v: number | null) => { if (v != null && g[k] == null) (g as Record<string, unknown>)[k] = v; };
    set("total", pick(o, ["totalKilocalories", "totalCalories"]));
    set("active", pick(o, ["activeKilocalories", "activeCalories"]));
    set("bmr", pick(o, ["bmrKilocalories", "bmrCalories"]));
    set("steps", pick(o, ["totalSteps", "steps"]));
    set("stepGoal", pick(o, ["dailyStepGoal", "stepGoal", "totalStepGoal"]));
    set("rhr", pick(o, ["restingHeartRate", "restingHeartRateValue"]));
    set("stress", pick(o, ["averageStressLevel", "overallStressLevel", "avgStressLevel"]));
    set("floors", pick(o, ["floorsAscended", "floorsClimbed"]));
    const mod = pick(o, ["moderateIntensityMinutes"]), vig = pick(o, ["vigorousIntensityMinutes"]);
    if (mod != null || vig != null) set("intensityMin", (mod || 0) + 2 * (vig || 0));
    const sleepS = pick(o, ["sleepTimeSeconds", "totalSleepSeconds", "sleepDurationInSeconds"]);
    if (sleepS != null) set("sleepMin", Math.round(sleepS / 60));
    set("sleepScore", pick(o, ["overallSleepScore", "sleepScore", "overall"]));
    set("bodyBattery", pick(o, ["bodyBatteryHighestValue", "highestBodyBattery", "charged", "bodyBatteryMax"]));
    set("hrv", pick(o, ["lastNightAvg", "hrvValue", "weeklyAvg"]));
    set("vo2", pick(o, ["vo2MaxPreciseValue", "vo2MaxValue", "generic"]));
    by.set(date, g);
  }
  return [...by.values()].filter((g) => Object.keys(g).length > 1);
}

export function mapWeights(reply: unknown): { date: string; kg: number; fat: number | null }[] {
  const out = new Map<string, { date: string; kg: number; fat: number | null }>();
  for (const { date, o } of dated(reply)) {
    const w = pick(o, ["weight", "latestWeight", "weightInGrams"]);
    if (w == null || w <= 0) continue;
    const kg = w > 1000 ? w / 1000 : w; // the API reports grams
    if (kg < 30 || kg > 300) continue;
    out.set(date, { date, kg: Math.round(kg * 10) / 10, fat: pick(o, ["bodyFat", "bodyFatPercentage"]) });
  }
  return [...out.values()];
}

export function mapActivities(reply: unknown): { date: string; e: ExerciseEntry }[] {
  const list = Array.isArray(reply) ? reply : (reply as { activityList?: unknown[] })?.activityList || [];
  return (list as Record<string, unknown>[]).filter((a) => a && isDate(a.startTimeLocal)).map((a) => {
    const type = (a.activityType as { typeKey?: string })?.typeKey || "";
    return { date: (a.startTimeLocal as string).slice(0, 10), e: {
      id: `g${a.activityId}`, ref: String(a.activityId), src: "garmin",
      name: (a.activityName as string) || type.replace(/_/g, " ") || "Workout",
      min: Math.round(((a.duration as number) || 0) / 60), kcal: Math.round((a.calories as number) || 0),
    } };
  });
}

// ---------- sync ----------
export type SyncLog = { step: string; ok: boolean; note?: string }[];

export async function sync(opts: { days?: number; transport?: Transport; onStep?: (s: string) => void } = {}): Promise<{ ok: boolean; log: SyncLog; error?: string }> {
  const key = tset.value.garmin.key;
  if (!key) return { ok: false, log: [], error: "Add your Garmin API key first." };
  if (!opts.transport && !IS_ANDROID) return { ok: false, log: [], error: "Garmin sync runs in the Android app. Garmin does not allow its API to be called from a web page." };
  const t = opts.transport || (await nativeTransport());
  const today = new Date();
  const end = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const last = tset.value.garmin.lastSync?.slice(0, 10);
  const days = opts.days ?? (last ? Math.min(60, Math.max(3, Math.round((Date.parse(end) - Date.parse(last)) / 86400000) + 2)) : 60);
  const start = addDays(end, -(days - 1));
  const log: SyncLog = [];
  let jwt: string;
  try { jwt = await token(t, key); } catch (e) { return { ok: false, log, error: (e as Error).message }; }

  const get = async (path: string): Promise<unknown> => {
    let r = await t.get(BASE + path, { Authorization: `Bearer ${jwt}`, Accept: "application/json" });
    if (r.status === 401) { jwt = await token(t, key, true); r = await t.get(BASE + path, { Authorization: `Bearer ${jwt}`, Accept: "application/json" }); }
    if (r.status === 429) throw new GarminError("Garmin asked to slow down. Try again later.", 429);
    if (r.status >= 400) throw new GarminError(`HTTP ${r.status}`, r.status);
    await t.wait(1000); // at most one request a second
    return r.data;
  };

  // 28-day chunks keep each reply a sensible size
  const chunks: [string, string][] = [];
  for (let s = start; s <= end; s = addDays(s, 28)) { const e = addDays(s, 27); chunks.push([s, e > end ? end : e]); }

  const raw: Record<string, unknown> = {};
  const days_: GarminDay[] = [];
  const jobs: [string, (s: string, e: string) => string, "daily" | "weight" | "acts"][] = [
    ["Daily summaries", (s, e) => `/usersummary-service/v2/dailysummaries?startDate=${s}&endDate=${e}`, "daily"],
    ["Sleep", (s, e) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${s}&endDate=${e}`, "daily"],
    ["HRV", (s, e) => `/hrv-service/hrv/daily/${s}/${e}`, "daily"],
    ["Body Battery", (s, e) => `/wellness-service/wellness/bodyBattery/reports/daily?startDate=${s}&endDate=${e}`, "daily"],
    ["VO2 max", (s, e) => `/metrics-service/metrics/maxmet/daily/${s}/${e}`, "daily"],
    ["Weight", (s, e) => `/weight-service/weight/range/${s}/${e}?includeAll=true`, "weight"],
    ["Workouts", (s, e) => `/activitylist-service/activities/search/activities?start=0&limit=100&startDate=${s}&endDate=${e}`, "acts"],
  ];
  for (const [name, path, kind] of jobs) {
    opts.onStep?.(name);
    try {
      for (const [s, e] of chunks) {
        const d = await get(path(s, e));
        raw[`${name} ${s}`] = d;
        if (kind === "daily") days_.push(...mapDaily(d));
        if (kind === "weight") for (const w of mapWeights(d)) setWeight({ date: w.date, kg: w.kg, fat: w.fat, src: "garmin" });
        if (kind === "acts") {
          const acts = mapActivities(d);
          const byDate = new Map<string, ExerciseEntry[]>();
          for (const a of acts) byDate.set(a.date, [...(byDate.get(a.date) || []), a.e]);
          for (const [date, es] of byDate) editDay(date, (x) => { x.exercise = [...(x.exercise || []).filter((y) => y.src !== "garmin"), ...es]; });
        }
      }
      log.push({ step: name, ok: true });
    } catch (e) {
      const err = e as GarminError;
      log.push({ step: name, ok: false, note: err.message });
      if (err.status === 429) break;
    }
  }
  // merge rows for the same date from different endpoints
  const merged = new Map<string, GarminDay>();
  for (const d of days_) merged.set(d.date, { ...(merged.get(d.date) || { date: d.date }), ...Object.fromEntries(Object.entries(d).filter(([, v]) => v != null)) } as GarminDay);
  putGarmin([...merged.values()], raw);
  const ok = log.some((l) => l.ok);
  if (ok) setT((x) => { x.garmin.lastSync = new Date().toISOString(); });
  return { ok, log, error: ok ? undefined : log[0]?.note || "Nothing synced." };
}
