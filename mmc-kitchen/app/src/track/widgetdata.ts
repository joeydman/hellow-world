/** Data for the Android home-screen widgets, recomputed whenever the diary, weights or goals change. */
import { registerPlugin } from "@capacitor/core";
import { dailyWeights, days, garmin, tset } from "./db";
import { fmtRate } from "./engine";
import { dayModel, E, EU, model, plannedFor, today } from "./model";
import { val } from "./nutrients";

type WidgetBridge = { update(o: { json: string }): Promise<void> };
const Bridge = registerPlugin<WidgetBridge>("WidgetBridge");

export function widgetPayload() {
  void days.value; void garmin.value; void tset.value; void dailyWeights.value; // track dependencies
  const date = today.value;
  const dm = dayModel(date);
  const m = model.value;
  const next = plannedFor(date).find((p) => !dm.d.entries.some((e) => e.src === "mmc" && e.ref?.startsWith(p.sku)));
  const ws = dailyWeights.value.slice(-30).map((w) => w.kg);
  return {
    date, unit: EU(),
    goal: E(dm.goal), food: E(dm.food), exercise: E(dm.exercise), remaining: E(dm.remaining), over: dm.remaining < 0,
    frac: Math.max(0, Math.min(1, dm.food / Math.max(1, dm.goal + dm.exercise))),
    protein: Math.round(val(dm.v, "p")), proteinT: m.t.p, fibre: Math.round(val(dm.v, "fb")), fibreT: m.t.fibre,
    sat: Math.round((val(dm.v, "sf") + val(dm.v, "tf")) * 10) / 10, satT: m.t.satMaxG,
    steps: dm.garmin?.steps ?? null, stepGoal: tset.value.goal.stepGoal,
    trend: m.trendKg == null ? null : m.trendKg.toFixed(1), rate: m.exp.kgWeek == null ? "Weigh in daily" : fmtRate(m.exp.kgWeek),
    weights: ws,
    next: next ? `${next.meal === 1 ? "Lunch" : "Dinner"}: ${next.name}` : null,
  };
}

let last = "";
export function pushWidgets() {
  const json = JSON.stringify(widgetPayload());
  if (json === last) return;
  last = json;
  Bridge.update({ json }).catch(() => { /* widgets not installed in this build */ });
}
