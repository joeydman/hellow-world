import { BY_SKU, ING } from "../data";
import { CAN_DOWNLOAD, toCSV, download, share } from "../logic/csv";
import { fmtDay } from "../logic/dates";
import { SESSION_LABEL } from "../logic/plan";
import type { Session } from "../logic/plan";
import { fmtQty, shoppingList } from "../logic/shop";
import type { ShopItem } from "../logic/shop";
import { planFor, state, update, week } from "../store";
import { go, route } from "../ui";
import { WeekBar } from "./Plan";
import { useState } from "preact/hooks";

export const sessionFromRoute = (): Session | "all" => {
  const x = route.value[1];
  return x === "wed" || x === "all" ? x : "sun";
};

export function SessionSeg({ base, s, all = true }: { base: string; s: Session | "all"; all?: boolean }) {
  return (
    <div class="seg" role="group" aria-label="Session" style="margin-bottom:12px">
      <button aria-pressed={s === "sun"} onClick={() => go(base, "sun")}>Sunday</button>
      <button aria-pressed={s === "wed"} onClick={() => go(base, "wed")}>Wednesday</button>
      {all && <button aria-pressed={s === "all"} onClick={() => go(base, "all")}>Whole week</button>}
    </div>
  );
}

export function listText(items: ShopItem[], title: string): string {
  const lines = [title, ""];
  let aisle = "";
  for (const it of items) {
    if (it.aisle !== aisle) { aisle = it.aisle; lines.push("", aisle); }
    lines.push(`- ${it.name}: ${fmtQty(it.id, it.grams)}`);
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n");
}

export function Shop() {
  const s = sessionFromRoute();
  const plan = planFor(week.value);
  const items = shoppingList(plan, s, BY_SKU, ING);
  const tickKey = `${plan.week}:${s}`;
  const ticks = new Set(state.value.ticks[tickKey] || []);
  const [msg, setMsg] = useState("");
  const toggle = (id: string) => update((st) => {
    const set = new Set(st.ticks[tickKey] || []);
    set.has(id) ? set.delete(id) : set.add(id);
    st.ticks[tickKey] = [...set];
  });
  const buy = items.filter((x) => !x.pantry);
  const pantry = items.filter((x) => x.pantry);
  const title = `Shopping list, ${s === "all" ? "whole week" : SESSION_LABEL[s]}, week of ${fmtDay(plan.week)}`;

  const Row = ({ it }: { it: ShopItem }) => (
    <li>
      <label class={`tick ${ticks.has(it.id) ? "done" : ""}`}>
        <input type="checkbox" checked={ticks.has(it.id)} onChange={() => toggle(it.id)} />
        <span class="grow"><span class="t">{it.name}</span><br /><span class="tiny">{it.uses.length} recipe{it.uses.length > 1 ? "s" : ""}</span></span>
        <span class="qty">{fmtQty(it.id, it.grams)}</span>
      </label>
    </li>
  );
  const grouped = (list: ShopItem[]) => {
    const out: [string, ShopItem[]][] = [];
    for (const it of list) {
      const last = out[out.length - 1];
      if (last && last[0] === it.aisle) last[1].push(it); else out.push([it.aisle, [it]]);
    }
    return out;
  };

  return (
    <div>
      <WeekBar />
      <SessionSeg base="shop" s={s} />
      {!items.length ? (
        <div class="card"><p>Nothing planned for this session yet.</p><button class="btn primary" onClick={() => go("plan")}>Go to the planner</button></div>
      ) : (
        <>
          <div class="banner">Weights are raw or dry, as you buy them. Prices and the cheapest split across stores come once supermarket prices are loaded.</div>
          <div class="row no-print" style="margin-bottom:12px">
            <button class="btn small" onClick={async () => setMsg((await share(title, listText(items, title))) === "failed" ? "Could not share" : "Done")}>Share</button>
            <button class="btn small" onClick={() => download(`shopping-${plan.week}-${s}.csv`, toCSV([["aisle", "ingredient", "grams", "quantity", "pantry", "recipes"],
              ...items.map((x) => [x.aisle, x.name, Math.round(x.grams), fmtQty(x.id, x.grams), x.pantry ? "yes" : "no", x.uses.join(" ")])]))}>CSV</button>
            {CAN_DOWNLOAD && <button class="btn small" onClick={() => window.print()}>Print or PDF</button>}
            <span class="tiny" role="status">{msg}</span>
          </div>
          <h1 class="print-only" style="display:none">{title}</h1>
          {grouped(buy).map(([aisle, list]) => (
            <div class="card" key={aisle}>
              <h3>{aisle}</h3>
              <ul class="list">{list.map((it) => <Row key={it.id} it={it} />)}</ul>
            </div>
          ))}
          {pantry.length > 0 && (
            <div class="card">
              <h3>Pantry check</h3>
              <p class="tiny">Small amounts. Buy only if you have run out.</p>
              <ul class="list">{pantry.map((it) => <Row key={it.id} it={it} />)}</ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
