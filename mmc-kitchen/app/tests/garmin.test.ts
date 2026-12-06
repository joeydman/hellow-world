import { describe, expect, it } from "vitest";
import { dated, jwtExp, mapActivities, mapDaily, mapWeights, pick, sync, type Transport } from "../src/track/garmin";
import { setT, garmin, weights, days } from "../src/track/db";

const DAILY = [{ calendarDate: "2026-12-01", totalKilocalories: 2900, activeKilocalories: 700, bmrKilocalories: 1850, totalSteps: 9500, dailyStepGoal: 8000,
  restingHeartRate: 54, averageStressLevel: 30, moderateIntensityMinutes: 20, vigorousIntensityMinutes: 15, floorsAscended: 8 }];
const SLEEP = [{ calendarDate: "2026-12-01", sleepTimeSeconds: 7 * 3600 + 1800, sleepScores: { overall: { value: 82 } } }];
const WEIGHT = { dailyWeightSummaries: [{ summaryDate: "2026-12-01", latestWeight: { calendarDate: "2026-12-01", weight: 83250, bodyFat: 18.5 } }] };
const ACTS = [{ activityId: 123, activityName: "Push day", startTimeLocal: "2026-12-01 18:05:00", duration: 3900, calories: 410, activityType: { typeKey: "strength_training" } }];

const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, "").replace(/\+/g, "-").replace(/\//g, "_");
const JWT = `${b64({ alg: "none" })}.${b64({ exp: Math.floor(Date.now() / 1000) + 7200 })}.sig`;

describe("Garmin mapping", () => {
  it("reads the token expiry", () => { expect(jwtExp(JWT)!).toBeGreaterThan(Date.now()); });
  it("finds dated objects and numbers at any depth", () => {
    expect(dated(WEIGHT).map((d) => d.date)).toEqual(["2026-12-01", "2026-12-01"]);
    expect(pick(SLEEP[0], ["overall"])).toBe(82);
  });
  it("maps daily summaries and sleep", () => {
    const d = mapDaily(DAILY)[0];
    expect(d).toMatchObject({ date: "2026-12-01", total: 2900, active: 700, bmr: 1850, steps: 9500, stepGoal: 8000, rhr: 54, intensityMin: 50, floors: 8 });
    const s = mapDaily(SLEEP)[0];
    expect(s.sleepMin).toBe(450);
    expect(s.sleepScore).toBe(82);
  });
  it("converts weight from grams", () => {
    expect(mapWeights(WEIGHT)).toEqual([{ date: "2026-12-01", kg: 83.3, fat: 18.5 }]);
  });
  it("maps workouts", () => {
    expect(mapActivities(ACTS)[0]).toMatchObject({ date: "2026-12-01", e: { name: "Push day", min: 65, kcal: 410, src: "garmin" } });
  });
});

describe("Garmin sync with a fake server", () => {
  it("exchanges the key, pulls each endpoint once a second and stores the results", async () => {
    const calls: string[] = [];
    let waited = 0;
    const t: Transport = {
      post: async (url, h) => { calls.push(`POST ${url}`); expect(h.Authorization).toBe("ApiKey test-key-123456"); return { status: 200, data: JWT }; },
      get: async (url, h) => {
        calls.push(url); expect(h.Authorization).toBe(`Bearer ${JWT}`);
        if (url.includes("dailysummaries")) return { status: 200, data: DAILY };
        if (url.includes("sleep-service")) return { status: 200, data: SLEEP };
        if (url.includes("weight-service")) return { status: 200, data: WEIGHT };
        if (url.includes("activitylist")) return { status: 200, data: ACTS };
        return { status: 404, data: null };
      },
      wait: async (ms) => { waited += ms; },
    };
    setT((x) => { x.garmin.key = "test-key-123456"; x.garmin.lastSync = null; });
    const r = await sync({ days: 7, transport: t });
    expect(r.ok).toBe(true);
    expect(calls[0]).toContain("/personal-api-key/token");
    expect(r.log.find((l) => l.step === "HRV")!.ok).toBe(false); // 404 is reported, others continue
    expect(garmin.value["2026-12-01"]).toMatchObject({ total: 2900, sleepMin: 450 });
    expect(weights.value.find((w) => w.src === "garmin")!.kg).toBe(83.3);
    expect(days.value["2026-12-01"].exercise![0].name).toBe("Push day");
    expect(waited).toBeGreaterThanOrEqual(1000 * 4);
  });
  it("reports a rejected key clearly", async () => {
    const t: Transport = { post: async () => ({ status: 401, data: "" }), get: async () => ({ status: 500, data: null }), wait: async () => {} };
    setT((x) => { x.garmin.key = "bad-key-12345678"; });
    const r = await sync({ days: 3, transport: t });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/did not accept/);
  });
});
