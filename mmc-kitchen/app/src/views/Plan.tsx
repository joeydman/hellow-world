import { useState } from "preact/hooks";
import { BY_SKU, DATA, nut } from "../data";
import type { Product } from "../data";
import { addDays, DAYS, fmtDay, iso } from "../logic/dates";
import { dayNut, daysAfterCook, SESSION_LABEL, sessionOf, sessionSlots, slotMeal, storage } from "../logic/plan";
import type { Session, WeekPlan } from "../logic/plan";
import { fillWeek, planFor, setPlan, shiftWeek, state, uid, update, week } from "../store";
import type { LogEntry } from "../store";
import { r0, sheet, Tag } from "../ui";

export function WeekBar() {
  return (
    <div class="row between" style="margin-bottom:8px">
      <button class="btn small" onClick={() => shiftWeek(-1)} aria-label="Previous week">Prev</button>
      <strong>Week of {fmtDay(week.value)}</strong>
      <button class="btn small" onClick={() => shiftWeek(1)} aria-label="Next week">Next</button>
    </div>
  );
}

export function Plan() {
  const plan = planFor(week.value);
  const by = BY_SKU;
  const setVersion = (v: WeekPlan["version"]) => setPlan({ ...plan, version: v });
  return (
    <div>
      <WeekBar />
      <div class="row" style="margin-bottom:12px">
        <div class="seg" role="group" aria-label="Recipe version">
          <button aria-pressed={plan.version === "smart"} onClick={() => setVersion("smart")}>LDL-smart</button>
          <button aria-pressed={plan.version === "clone"} onClick={() => setVersion("clone")}>MMC copy</button>
        </div>
        <span class="grow" />
        <button class="btn small primary" onClick={() => fillWeek(plan.week)}>{plan.slots.some(Boolean) ? "Refill" : "Fill for me"}</button>
        {plan.slots.some(Boolean) && <button class="btn small" onClick={() => setPlan({ ...plan, slots: plan.slots.map(() => null) })}>Clear</button>}
      </div>
      {(["sun", "wed"] as Session[]).map((s) => (
        <div class="card" key={s}>
          <div class="session-head">
            <span>{SESSION_LABEL[s]}, {fmtDay(s === "sun" ? addDays(plan.week, -1) : addDays(plan.week, 2))}</span>
            <span class="tiny">{sessionSlots(s).filter((i) => plan.slots[i]).length} meals</span>
          </div>
          {[...new Set(sessionSlots(s).map((i) => Math.floor(i / 2)))].map((d) => {
            const n = dayNut(plan, d, by, plan.version);
            return (
              <div class="day" key={d}>
                <div class="dn">{DAYS[d].slice(0, 3)}<div class="tiny">{r0(n.protein_g)} g P</div></div>
                <div>{[d * 2, d * 2 + 1].map((i) => <SlotRow key={i} plan={plan} i={i} />)}</div>
              </div>
            );
          })}
        </div>
      ))}
      <p class="tiny">Meals are kept in the fridge for up to the days shown on each recipe (food safety guidance, 3 to 4 days for most cooked meals). Later meals are marked freeze: freeze them on cook day and thaw in the fridge the night before.</p>
    </div>
  );
}

function SlotRow({ plan, i }: { plan: WeekPlan; i: number }) {
  const sku = plan.slots[i];
  const p = sku ? BY_SKU[sku] : null;
  const st = p ? storage(p, i) : null;
  const date = addDays(plan.week, Math.floor(i / 2));
  const logged = sku ? state.value.log.find((e) => e.id === `${date}-${i}` && e.sku === sku) : undefined;
  return (
    <div class="slot">
      <span class="meal">{slotMeal(i)}</span>
      <button class="pick" onClick={() => pickMeal(plan, i)} aria-label={`${slotMeal(i)} ${DAYS[Math.floor(i / 2)]}: ${p ? p.name : "empty"}. Change`}>
        <span class="nm">{p ? p.name : <span class="muted">Choose a meal</span>}</span>
        {p && <span class="tiny">{r0(nut(p, plan.version).protein_g)} g protein, {nut(p, plan.version).sat_fat_g} g sat fat
          {st === "freeze" && <> <span class="tag estimate">freeze, eaten day {daysAfterCook(i)}</span></>}
          {st === "too_long" && <> <span class="tag fail">does not keep to day {daysAfterCook(i)}</span></>}
          {logged && <> <span class="tag checked">{logged.status}{logged.rating ? ` ${logged.rating}/5` : ""}</span></>}
        </span>}
      </button>
      {p && <button class="btn small" onClick={() => logMeal(plan, i)} aria-label="Log this meal">Log</button>}
    </div>
  );
}

function pickMeal(plan: WeekPlan, i: number) {
  sheet.value = { title: `${slotMeal(i)}, ${DAYS[Math.floor(i / 2)]}`, body: <Picker plan={plan} i={i} /> };
}

function Picker({ plan, i }: { plan: WeekPlan; i: number }) {
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const [scope, setScope] = useState<"one" | "meal" | "session">("one");
  const s = state.value.settings;
  const list = DATA.products
    .filter((p) => (all || p.main) && !s.wontEatSku.includes(p.sku))
    .filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name));
  const choose = (sku: string | null) => {
    const sess = sessionOf(i);
    const slots = plan.slots.map((x, k) =>
      k === i || (scope === "meal" && sessionOf(k) === sess && k % 2 === i % 2) || (scope === "session" && sessionOf(k) === sess) ? sku : x);
    setPlan({ ...plan, slots });
    sheet.value = null;
  };
  return (
    <div class="stack">
      <input type="search" placeholder="Search meals" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search meals" />
      <div class="seg" role="group" aria-label="Apply to">
        <button aria-pressed={scope === "one"} onClick={() => setScope("one")}>This meal</button>
        <button aria-pressed={scope === "meal"} onClick={() => setScope("meal")}>Every {slotMeal(i).toLowerCase()}</button>
        <button aria-pressed={scope === "session"} onClick={() => setScope("session")}>Whole session</button>
      </div>
      <label class="row" style="min-height:44px"><input type="checkbox" checked={all} onChange={() => setAll(!all)} style="width:22px;height:22px" /> Show snacks, breakfasts and drinks</label>
      <ul class="list">
        {plan.slots[i] && <li><button class="item" onClick={() => choose(null)}><span class="t">Leave empty</span></button></li>}
        {list.map((p: Product) => (
          <li key={p.sku}><button class="item" onClick={() => choose(p.sku)}>
            <span class="grow"><span class="t">{p.name}</span><br />
              <span class="s">{r0(nut(p, plan.version).protein_g)} g protein, {nut(p, plan.version).sat_fat_g} g sat fat, keeps {p.fridge_days} days{p.freezer_months ? ", freezes" : ""}</span></span>
          </button></li>
        ))}
      </ul>
    </div>
  );
}

function logMeal(plan: WeekPlan, i: number) {
  const sku = plan.slots[i]!;
  const date = addDays(plan.week, Math.floor(i / 2));
  sheet.value = { title: `Log ${BY_SKU[sku].name}`, body: <LogForm sku={sku} date={date} slot={i} /> };
}

export function LogForm({ sku, date, slot }: { sku: string; date: string; slot?: number }) {
  const key = slot !== undefined ? `${date}-${slot}` : undefined;
  const existing = key ? state.value.log.find((e) => e.id === key) : undefined;
  const [status, setStatus] = useState<LogEntry["status"]>(existing?.status || "eaten");
  const [rating, setRating] = useState<number | undefined>(existing?.rating);
  const [note, setNote] = useState(existing?.note || "");
  const save = () => {
    update((s) => {
      const e: LogEntry = { id: key || `${iso(new Date())}-${uid()}`, date, sku, status, rating, note: note || undefined };
      s.log = s.log.filter((x) => x.id !== e.id).concat(e);
    });
    sheet.value = null;
  };
  return (
    <div class="stack">
      <div class="seg" role="group" aria-label="Status">
        {(["cooked", "eaten", "skipped"] as const).map((x) => <button key={x} aria-pressed={status === x} onClick={() => setStatus(x)}>{x[0].toUpperCase() + x.slice(1)}</button>)}
      </div>
      <div>
        <div class="tiny">Rating (optional)</div>
        <div class="row">{[1, 2, 3, 4, 5].map((r) => <button key={r} class="btn small" aria-pressed={rating === r} onClick={() => setRating(rating === r ? undefined : r)}>{r}</button>)}</div>
      </div>
      <label class="field"><span>Note (optional)</span><input type="text" value={note} onInput={(e) => setNote((e.target as HTMLInputElement).value)} /></label>
      <button class="btn primary" onClick={save}>Save</button>
    </div>
  );
}
