import { describe, expect, it } from "vitest";
import {
  addDays, checkIn, expenditure, gaps, habits, isComplete, mifflin, rate, streak, targets, trend, watchBias, exerciseAdjust,
  type Day, type Entry, type GarminDay, type Goal, type Profile, type Weigh,
} from "../src/track/engine";
import { fromRecord, KEYS, sum, scale, val } from "../src/track/nutrients";
import { score, terms, search, mmcServe, amountVec, toFood, type FoodsDb } from "../src/track/foods";
import { offToFood, fdcToFood, lookupBarcode } from "../src/track/online";
import { DATA } from "../src/data";
import foodsJson from "../../data/build/foods.json";

const P: Profile = { sex: "m", age: 30, heightCm: 178, activity: 1.55 };
const G: Goal = { preset: "lose_050", macro: "heart", proteinG: 150, stepGoal: 8000, exerciseCredit: 0 };
const TODAY = "2026-12-06";

const entry = (kcal: number, extra: Record<string, number> = {}): Entry => ({
  id: Math.random().toString(36), meal: 0, name: "x", src: "quick", qty: 1, unit: "serve",
  n: fromRecord({ kj: kcal * 4.184, ...extra }),
});
/** n days ending yesterday, eating `kcal` a day in three entries; weight falling by `kgDay`. */
function sim(n: number, kcal: number, start: number, kgDay: number, noise = 0) {
  const days: Day[] = [], weights: Weigh[] = [];
  for (let i = n; i >= 1; i--) {
    const date = addDays(TODAY, -i);
    days.push({ date, entries: [entry(kcal / 3), entry(kcal / 3), entry(kcal / 3)] });
    const wob = noise ? Math.sin(i * 2.3) * noise : 0;
    weights.push({ date, kg: start + kgDay * (n - i) + wob });
  }
  return { days, weights };
}

describe("nutrients", () => {
  it("sums and keeps unknowns null", () => {
    const a = fromRecord({ kj: 100, p: 5 }), b = fromRecord({ kj: 50 });
    const s = sum([a, b]);
    expect(val(s, "kj")).toBe(150);
    expect(s[KEYS.indexOf("p")]).toBe(5);
    expect(s[KEYS.indexOf("chol")]).toBeNull();
    expect(val(scale(a, 2), "p")).toBe(10);
  });
});

describe("trend weight", () => {
  it("smooths day-to-day noise and follows the true slope", () => {
    const { weights } = sim(60, 2200, 85, -0.05, 0.8);
    const t = trend(weights);
    const last = t[t.length - 1];
    const truth = 85 - 0.05 * 59;
    expect(Math.abs(last.trend - truth)).toBeLessThan(0.9); // EWMA lags about 1/alpha days behind
    // the trend moves far less day to day than the raw weights
    const rawSteps = weights.slice(1).map((w, i) => Math.abs(w.kg - weights[i].kg));
    const trSteps = t.slice(1).map((p, i) => Math.abs(p.trend - t[i].trend));
    expect(Math.max(...trSteps)).toBeLessThan(Math.max(...rawSteps) / 3);
  });
  it("carries the trend over missed days and catches up after a gap", () => {
    const t = trend([{ date: "2026-11-01", kg: 80 }, { date: "2026-11-11", kg: 82 }]);
    expect(t).toHaveLength(11);
    expect(t[5].kg).toBeNull();
    expect(t[5].trend).toBe(80);
    expect(t[10].trend).toBeCloseTo(80 + 2 * (1 - 0.9 ** 10), 5);
  });
  it("regression rate recovers the slope", () => {
    const { weights } = sim(28, 2200, 85, -0.07, 0.5);
    expect(rate(weights, addDays(TODAY, -1), 28).kgWeek!).toBeCloseTo(-0.49, 1);
  });
});

describe("expenditure", () => {
  it("Mifflin-St Jeor for an 83 kg, 178 cm, 30-year-old man", () => {
    expect(mifflin(83, P)).toBeCloseTo(10 * 83 + 6.25 * 178 - 150 + 5, 6); // 1797.5
  });
  it("recovers true expenditure from intake and weight once data is complete", () => {
    // true TDEE 2700, eating 2200 -> deficit 500 -> -500/7700 kg a day
    const { days, weights } = sim(35, 2200, 85, -500 / 7700);
    const e = expenditure(days, weights, [], P, TODAY);
    expect(e.confidence).toBe(1);
    expect(e.observed!).toBeGreaterThan(2650);
    expect(e.observed!).toBeLessThan(2750);
    expect(Math.abs(e.kcal - 2700)).toBeLessThan(50);
  });
  it("leans on the prior with little data", () => {
    const { days, weights } = sim(6, 2200, 85, -500 / 7700);
    const e = expenditure(days, weights, [], P, TODAY);
    expect(e.confidence).toBe(0);
    expect(e.priorSource).toBe("formula");
    expect(e.kcal).toBe(e.prior); // all weight on the formula prior
    expect(e.prior).toBeGreaterThan(2700); expect(e.prior).toBeLessThan(2900);
    expect(e.notes.join(" ")).toMatch(/days logged/);
  });
  it("uses Garmin as the prior when synced, and reports watch bias", () => {
    const { days, weights } = sim(35, 2200, 85, -500 / 7700);
    const g: GarminDay[] = days.map((d) => ({ date: d.date, total: 3100, active: 900, steps: 9000 }));
    const e = expenditure(days, weights, g, P, TODAY);
    expect(e.priorSource).toBe("garmin");
    expect(e.prior).toBe(3100);
    expect(watchBias(e)!).toBeCloseTo(3100 / e.observed!, 3); // watch reads about 15% high here
  });
  it("partial days do not count toward the estimate", () => {
    const d: Day = { date: "2026-12-01", entries: [entry(400)] };
    expect(isComplete(d, TODAY)).toBe(false);
    expect(isComplete({ ...d, complete: true }, TODAY)).toBe(true);
    expect(isComplete({ date: "2026-12-01", entries: [entry(600), entry(600), entry(600)], complete: false }, TODAY)).toBe(false);
  });
  it("flags implausible results and cuts their weight", () => {
    const { days, weights } = sim(35, 900, 85, 0.1); // gaining on 900 kcal: impossible, so logging is incomplete
    days.forEach((d) => (d.complete = true));
    const e = expenditure(days, weights, [], P, TODAY);
    expect(e.confidence).toBeLessThan(0.3);
    expect(e.notes.join(" ")).toMatch(/unlikely/);
  });
});

describe("targets", () => {
  it("sets a deficit from the rate preset and fixes protein", () => {
    const t = targets(G, 2700, 83);
    expect(t.rateKgWeek).toBeCloseTo(-0.415, 3);
    expect(t.kcal).toBe(Math.round((2700 - (0.415 * 7700) / 7) / 10) * 10); // about 2240
    expect(t.p).toBe(150);
    expect(t.satMaxG).toBe(Math.round((t.kcal * 0.07) / 9));
    expect(t.fibre).toBe(30);
    expect(t.sodium).toBe(2000);
    expect(t.f * 9 + t.p * 4 + t.c * 4).toBeGreaterThan(t.kcal - 20);
  });
  it("never goes below the floor", () => {
    const t = targets({ ...G, preset: "lose_075" }, 1600, 83);
    expect(t.kcal).toBe(1500);
    expect(t.floorApplied).toBe(true);
  });
  it("low carb is about 26% carbohydrate, not ketogenic", () => {
    const t = targets({ ...G, macro: "lowcarb", preset: "maintain" }, 2700, 83);
    expect((t.c * 4) / t.kcal).toBeGreaterThan(0.2);
  });
  it("exercise credit is off by default and only counts above-usual activity", () => {
    const g: GarminDay[] = Array.from({ length: 28 }, (_, i) => ({ date: addDays(TODAY, -28 + i), active: 600 }));
    expect(exerciseAdjust(G, { date: TODAY, active: 1000 }, g, 0)).toBe(0);
    expect(exerciseAdjust({ ...G, exerciseCredit: 0.5 }, { date: TODAY, active: 1000 }, g, 0)).toBe(200);
  });
});

describe("weekly check-in", () => {
  it("asks for more data in the first two weeks", () => {
    const { days, weights } = sim(10, 2200, 85, -0.06);
    expect(checkIn(days, weights, [], G, TODAY).status).toBe("collecting");
  });
  it("asks for better logging before changing anything", () => {
    const { days, weights } = sim(28, 2200, 85, -0.06);
    for (const d of days.slice(-4)) d.entries = [entry(500)];
    expect(checkIn(days, weights, [], G, TODAY).status).toBe("logging");
  });
  it("says change nothing when on track", () => {
    const { days, weights } = sim(28, 2200, 85, (-0.005 * 84) / 7);
    const c = checkIn(days, weights, [], G, TODAY);
    expect(c.status).toBe("on_track");
    expect(c.kcalChange).toBe(0);
  });
  it("trims calories by at most 200 when not losing", () => {
    const { days, weights } = sim(28, 2600, 85, 0.02);
    const c = checkIn(days, weights, [], G, TODAY);
    expect(c.status).toBe("wrong_way");
    expect(c.kcalChange).toBe(-200);
  });
  it("suggests steps first when steps are well under goal", () => {
    const { days, weights } = sim(28, 2600, 85, 0);
    const g = days.map((d) => ({ date: d.date, steps: 4500 }));
    const c = checkIn(days, weights, g, G, TODAY);
    expect(c.stepsChange).toBe(2000);
    expect(c.kcalChange).toBe(0);
  });
  it("adds calories when losing too fast", () => {
    const { days, weights } = sim(28, 1800, 85, -0.15);
    const c = checkIn(days, weights, [], G, TODAY);
    expect(c.status).toBe("too_fast");
    expect(c.kcalChange).toBeGreaterThan(0);
    expect(c.kcalChange).toBeLessThanOrEqual(200);
  });
});

describe("habits and gaps", () => {
  it("counts the week's habits and the logging streak", () => {
    const { days, weights } = sim(10, 2200, 85, -0.05);
    days[days.length - 1].entries.push(entry(0, { p: 160, fb: 35, sf: 10, na: 1500 }));
    const t = targets(G, 2700, 83);
    const ws = addDays(TODAY, -6);
    const h = habits(days, weights, [], t, G, ws, TODAY);
    expect(h.logged).toBe(6);
    expect(h.weighed).toBe(6);
    expect(h.protein).toBe(1);
    expect(h.fibre).toBe(1);
    expect(streak(days, TODAY)).toBe(10);
  });
  it("lists what is left to hit and what is over", () => {
    const t = targets(G, 2700, 83);
    const v = fromRecord({ kj: 1000 * 4.184, p: 100, fb: 10, sf: 40, na: 2500 });
    const g = gaps(v, t).map((x) => x.key);
    expect(g).toEqual(["p", "fb", "sat", "na"]);
  });
});

describe("food search", () => {
  const db = foodsJson as unknown as FoodsDb;
  it("finds common foods first", () => {
    const r = search(db, [], "egg boiled");
    expect(r[0].name.toLowerCase()).toContain("egg");
    const banana = search(db, [], "banana");
    expect(banana.slice(0, 5).some((f) => /^banana/i.test(f.name))).toBe(true);
    expect(terms("Bananas")).toEqual(["banana"]);
    expect(score("Egg, chicken, whole, boiled", ["egg"])).toBeGreaterThan(score("Fried rice, with egg", ["egg"]));
  });
  it("includes MMC meals as bought and as home versions", () => {
    const r = search(db, [], "mmc");
    expect(r.some((f) => f.src === "mmc")).toBe(true);
    const p = DATA.products[0];
    const bought = mmcServe(p, "bought");
    expect(val(bought, "p")).toBe(p.mmc.label.protein_g);
    expect(bought[KEYS.indexOf("chol")]).not.toBeNull(); // filled from the recipe estimate
  });
  it("scales per 100 g to the amount", () => {
    const egg = db.foods.find((f) => f[0] === "a11101001" || /^Egg, chicken, whole, boiled/.test(f[1]))!;
    const f = toFood(db, egg);
    const v = amountVec(f, 51, 1);
    expect(val(v, "p")).toBeCloseTo((val(f.per100!, "p") * 51) / 100, 6);
  });
});

describe("online lookups", () => {
  it("maps Open Food Facts units (sodium in g to mg, kcal to kJ)", () => {
    const f = offToFood("9300000000000", { product_name: "Greek yoghurt", brands: "Test", serving_quantity: 170, serving_size: "170 g",
      nutriments: { "energy-kcal_100g": 100, proteins_100g: 9, fat_100g: 4, "saturated-fat_100g": 2.5, carbohydrates_100g: 6, sodium_100g: 0.05, cholesterol_100g: 0.012 } }, TODAY)!;
    expect(val(f.per100, "kj")).toBeCloseTo(418.4, 1);
    expect(val(f.per100, "na")).toBeCloseTo(50, 6);
    expect(val(f.per100, "chol")).toBeCloseTo(12, 6);
    expect(f.servings[0][1]).toBe(170);
    expect(f.per100[KEYS.indexOf("tf")]).toBeNull();
  });
  it("handles a missing product and bad codes without throwing", async () => {
    const get = async () => ({ status: 404, data: { status: 0 } });
    expect((await lookupBarcode("9300000000000", TODAY, get)).error).toMatch(/label/);
    expect((await lookupBarcode("abc", TODAY, get)).error).toBeTruthy();
    const boom = async () => { throw new Error("offline"); };
    expect((await lookupBarcode("9300000000000", TODAY, boom)).error).toMatch(/connection/);
  });
  it("maps USDA nutrient numbers", () => {
    const f = fdcToFood({ fdcId: 1, description: "Oats", foodNutrients: [{ nutrientNumber: "208", value: 379 }, { nutrientNumber: "203", value: 13 }, { nutrientNumber: "291", value: 10 }, { nutrientNumber: "605", value: 0 }] }, TODAY)!;
    expect(val(f.per100, "kj")).toBeCloseTo(1585.7, 0);
    expect(val(f.per100, "fb")).toBe(10);
    expect(f.per100[KEYS.indexOf("tf")]).toBe(0);
  });
});

describe("search ranking", () => {
  const db = foodsJson as unknown as FoodsDb;
  it("puts whole-word matches ahead of longer words that start the same", () => {
    const r = search(db, [], "egg boiled").slice(0, 3).map((f) => f.name);
    expect(r[0]).toMatch(/^Egg, chicken/);
    expect(r.some((n) => /^Eggplant/.test(n))).toBe(false);
  });
});
