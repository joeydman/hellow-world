import { describe, expect, it } from "vitest";
import { isoDate, mergeMfp, parseCSV, parseMfp } from "../src/track/mfp";

const NUT = `Date,Meal,Calories,Fat (g),Saturated Fat,Polyunsaturated Fat,Monounsaturated Fat,Trans Fat,Cholesterol,Sodium (mg),Potassium,Carbohydrates (g),Fiber,Sugar,Protein (g),Vitamin A,Vitamin C,Calcium,Iron,Note
2026-11-01,Breakfast,520,14.2,3.1,2,6,0,210,480,600,55,8,12,38,10,5,20,15,
2026-11-01,Dinner,710,20,5.5,3,9,0.2,95,900,1100,60,9,8,52,0,0,0,0,"pasta, home"
bad,Lunch,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,1,
`;

describe("MyFitnessPal import", () => {
  it("parses quoted CSV", () => {
    expect(parseCSV('a,"b, c","d ""e"""\n1,2,3')).toEqual([["a", "b, c", 'd "e"'], ["1", "2", "3"]]);
  });
  it("reads ISO and Australian dates", () => {
    expect(isoDate("2026-11-01")).toBe("2026-11-01");
    expect(isoDate("3/11/2026")).toBe("2026-11-03");
    expect(isoDate("nope")).toBeNull();
  });
  it("turns nutrition rows into one entry per meal", () => {
    const r = parseMfp(NUT);
    expect(r.kind).toBe("nutrition");
    expect(r.rows).toBe(2);
    expect(r.skipped).toBe(1);
    const es = r.entries["2026-11-01"];
    expect(es.map((e) => e.meal)).toEqual([0, 2]);
    expect(es[0].n[0]).toBeCloseTo(520 * 4.184, 0); // kJ
    expect(es[0].n[1]).toBe(38); // protein
    expect(es[1].n[3]).toBe(5.5); // sat fat
    expect(es[0].n[11]).toBe(8); // fibre
  });
  it("converts pounds when asked", () => {
    const r = parseMfp("Date,Weight\n2026-11-01,185\n2026-11-02,184.4\n", { lb: true });
    expect(r.kind).toBe("weight");
    expect(r.weights[0].kg).toBeCloseTo(83.9, 1);
  });
  it("reads exercise", () => {
    const r = parseMfp("Date,Exercise,Type,Exercise Calories,Exercise Minutes\n2026-11-01,Running,Cardio,400,40\n");
    expect(r.kind).toBe("exercise");
    expect(r.exercise["2026-11-01"][0]).toMatchObject({ name: "Running", kcal: 400, min: 40 });
  });
  it("replaces earlier imports and keeps your own entries", () => {
    const r = parseMfp(NUT);
    const own = { id: "x", meal: 1, name: "Mine", src: "a", qty: 1, unit: "g", n: [] };
    const once = mergeMfp({ "2026-11-01": { date: "2026-11-01", entries: [own] } }, r);
    const twice = mergeMfp(once, r);
    expect(twice["2026-11-01"].entries.length).toBe(3);
    expect(twice["2026-11-01"].entries[0].name).toBe("Mine");
  });
});
