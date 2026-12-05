import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { BY_SKU, DATA } from "../src/data";
import { addDays, weekStart } from "../src/logic/dates";
import { autofill, daysAfterCook, eligible, emptyPlan, portions, sessionOf, storage, weekNut } from "../src/logic/plan";
import type { FillOptions } from "../src/logic/plan";
import { fmtQty, shoppingList } from "../src/logic/shop";
import { CAPACITY, isSide, schedule, scaledMinutes } from "../src/logic/timeline";
import { toCSV } from "../src/logic/csv";

const W = "2026-12-07";
const opts = (o: Partial<FillOptions> = {}): FillOptions => ({
  perSession: 2, wontEatSku: new Set(), wontEatIng: new Set(), ratings: {}, recent: new Set(), seed: 42, version: "smart", ...o,
});

describe("data bundle", () => {
  it("has all 117 products with a method and both versions", () => {
    expect(DATA.products.length).toBe(117);
    for (const p of DATA.products) {
      expect(p.method.length).toBeGreaterThan(0);
      expect(p.clone.ing.length).toBeGreaterThan(0);
      expect(p.smart.ing.length).toBeGreaterThan(0);
      for (const [id] of [...p.clone.ing, ...p.smart.ing]) expect(DATA.ingredients[id], `${p.sku} ${id}`).toBeTruthy();
    }
  });
  it("never contains the excluded supplements", () => {
    const banned = /red yeast rice|berberine|niacin/i;
    for (const p of DATA.products) for (const [id] of p.smart.ing) expect(banned.test(DATA.ingredients[id].name)).toBe(false);
  });
});

describe("dates and sessions", () => {
  it("finds the Monday of a week", () => {
    expect(weekStart(new Date(2026, 11, 5))).toBe("2026-11-30"); // Saturday
    expect(weekStart(new Date(2026, 11, 7))).toBe("2026-12-07"); // Monday
    expect(weekStart(new Date(2026, 11, 13))).toBe("2026-12-07"); // Sunday
    expect(addDays(W, -1)).toBe("2026-12-06");
  });
  it("splits 14 slots into Sunday (Mon to Wed) and Wednesday (Thu to Sun) sessions", () => {
    const sun = [...Array(14).keys()].filter((i) => sessionOf(i) === "sun");
    expect(sun).toEqual([0, 1, 2, 3, 4, 5]);
    expect(daysAfterCook(0)).toBe(1); // Monday lunch, cooked Sunday
    expect(daysAfterCook(5)).toBe(3); // Wednesday dinner
    expect(daysAfterCook(6)).toBe(1); // Thursday lunch, cooked Wednesday
    expect(daysAfterCook(13)).toBe(4); // Sunday dinner
  });
  it("marks meals past their fridge life for the freezer", () => {
    const p = { ...DATA.products[0], fridge_days: 3, freezer_months: 3 };
    expect(storage(p, 13)).toBe("freeze");
    expect(storage(p, 6)).toBe("fridge");
    expect(storage({ ...p, freezer_months: 0 }, 13)).toBe("too_long");
  });
});

describe("planner", () => {
  it("fills all 14 slots with mains, two recipes per session, no repeats across sessions", () => {
    const plan = autofill(W, DATA.products, opts());
    expect(plan.slots.every(Boolean)).toBe(true);
    for (const sku of plan.slots) expect(BY_SKU[sku!].main).toBe(true);
    const sun = portions(plan, "sun"), wed = portions(plan, "wed");
    expect(sun.size).toBe(2);
    expect(wed.size).toBe(2);
    for (const k of sun.keys()) expect(wed.has(k)).toBe(false);
    expect([...sun.values()].reduce((a, b) => a + b)).toBe(6);
    expect([...wed.values()].reduce((a, b) => a + b)).toBe(8);
  });
  it("is repeatable for the same seed", () => {
    expect(autofill(W, DATA.products, opts()).slots).toEqual(autofill(W, DATA.products, opts()).slots);
  });
  it("respects won't-eat meals and ingredients", () => {
    const first = autofill(W, DATA.products, opts());
    const banned = new Set(first.slots.filter(Boolean) as string[]);
    const again = autofill(W, DATA.products, opts({ wontEatSku: banned }));
    for (const s of again.slots) expect(banned.has(s!)).toBe(false);
    const noChicken = autofill(W, DATA.products, opts({ wontEatIng: new Set(["chicken_breast"]) }));
    for (const s of noChicken.slots) expect(BY_SKU[s!].smart.ing.some(([id]) => id === "chicken_breast")).toBe(false);
  });
  it("prefers highly rated meals", () => {
    const pick = DATA.products.find((p) => eligible(p, opts()))!;
    const plan = autofill(W, DATA.products, opts({ ratings: { [pick.sku]: 5 }, seed: 7 }));
    expect(plan.slots).toContain(pick.sku);
  });
  it("adds up weekly nutrition from the chosen version", () => {
    const plan = emptyPlan(W);
    plan.slots[0] = "CH055";
    plan.slots[1] = "CH055";
    const w = weekNut(plan, BY_SKU, "smart");
    expect(w.meals).toBe(2);
    expect(w.total.protein_g).toBeCloseTo(2 * (BY_SKU.CH055.smart.nut.protein_g || 0), 5);
  });
});

describe("shopping list", () => {
  it("multiplies grams by portions and merges ingredients across recipes", () => {
    const plan = emptyPlan(W);
    [0, 2, 4].forEach((i) => (plan.slots[i] = "CH055"));
    const list = shoppingList(plan, "sun", BY_SKU, DATA.ingredients);
    const chicken = list.find((x) => x.id === "chicken_breast")!;
    const per = BY_SKU.CH055.smart.ing.find(([id]) => id === "chicken_breast")![1];
    expect(chicken.grams).toBeCloseTo(per * 3, 5);
    expect(shoppingList(plan, "wed", BY_SKU, DATA.ingredients)).toEqual([]);
  });
  it("formats quantities in plain metric", () => {
    expect(fmtQty("chicken_breast", 1234)).toBe("1.23 kg");
    expect(fmtQty("chicken_breast", 1500)).toBe("1.5 kg");
    expect(fmtQty("onion", 123)).toBe("125 g");
    expect(fmtQty("salt", 1.2)).toBe("1 g");
    expect(fmtQty("eggs", 300)).toMatch(/^6 eggs/);
  });
});

describe("prep timeline", () => {
  const plan = autofill(W, DATA.products, opts({ perSession: 3 }));
  const recipes = [...portions(plan, "wed")].map(([sku, n]) => ({ p: BY_SKU[sku], portions: n }));
  const tl = schedule(recipes);

  it("schedules every step once", () => {
    expect(tl.tasks.length).toBe(recipes.reduce((a, r) => a + r.p.method.length, 0));
  });
  it("never has the cook doing two hands-on steps at once", () => {
    const act = tl.tasks.filter((t) => t.active).sort((a, b) => a.start - b.start);
    for (let k = 1; k < act.length; k++) expect(act[k].start).toBeGreaterThanOrEqual(act[k - 1].end);
  });
  it("respects equipment capacity", () => {
    for (const [eq, cap] of Object.entries(CAPACITY)) {
      const ts = tl.tasks.filter((t) => t.eq === eq);
      // At each moment a task starts, count tasks running on that equipment.
      for (const t of ts) expect(ts.filter((u) => u.start <= t.start && t.start < u.end).length, eq).toBeLessThanOrEqual(cap);
    }
  });
  it("keeps steps of a recipe in order, letting side dishes run alongside", () => {
    for (const { p } of recipes) {
      const ts = tl.tasks.filter((t) => t.recipe === p.sku).sort((a, b) => a.step - b.step);
      for (let k = 1; k < ts.length; k++) {
        const prev = p.method[ts[k - 1].step - 1];
        if (!isSide(prev)) expect(ts[k].start).toBeGreaterThanOrEqual(ts[k - 1].end);
        else expect(ts[k].start).toBeGreaterThanOrEqual(ts[k - 1].start);
      }
      const last = ts[ts.length - 1];
      for (const t of ts.slice(0, -1)) expect(last.start).toBeGreaterThanOrEqual(t.end);
    }
  });
  it("is shorter than doing every recipe one after the other", () => {
    const serial = recipes.reduce((a, r) => a + r.p.method.reduce((b, s) => b + scaledMinutes(s, r.portions), 0), 0);
    expect(tl.total).toBeLessThan(serial);
  });
});

describe("csv", () => {
  it("quotes commas, quotes and new lines", () => {
    expect(toCSV([["a", 'b "c"', "d,e", 1, null]])).toBe('a,"b ""c""","d,e",1,\n');
  });
});

describe("writing style", () => {
  // Australian English, no em or en dashes, no emoji, in the app source and the bundled data.
  const files: string[] = [];
  const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css|html|json|webmanifest)$/.test(f) && files.push(p); } };
  walk(join(__dirname, "../src"));
  files.push(join(__dirname, "../index.html"), join(__dirname, "../../data/build/app-data.json"));
  it.each(files.map((f) => [f.split("mmc-kitchen/")[1], f]))("%s has no dashes or emoji", (_, f) => {
    const s = readFileSync(f as string, "utf8");
    expect(s).not.toMatch(/[‒-―]/);
    expect(s).not.toMatch(/\p{Extended_Pictographic}/u);
  });
  it("uses Australian spelling in the UI", () => {
    const s = files.filter((f) => f.endsWith(".tsx")).map((f) => readFileSync(f, "utf8")).join("\n");
    expect(s).not.toMatch(/(?<![-:])\b(color|flavor|favorite|organize|center)\b(?![-:])/);
  });
});
