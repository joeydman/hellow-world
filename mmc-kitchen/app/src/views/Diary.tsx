import { useState } from "preact/hooks";
import { addEntries, copyMeal, editDay, meals as savedMeals, removeEntry, replaceEntry, rid, saveMeal, tset } from "../track/db";
import { addDays, isComplete, type Entry } from "../track/engine";
import { dayModel, E, EU, MEALS, model, plannedFor, planEntryVec, say, today } from "../track/model";
import { IDX, KEYS, LABEL, scale, UNIT, val, type Vec } from "../track/nutrients";
import { MMC_KIND_LABEL } from "../track/foods";
import { fmtDay } from "../logic/dates";
import { go, Icon, route, sheet } from "../ui";
import { buzz } from "../track/native";

const kc = (v: Vec) => val(v, "kj") / 4.184;

export function Diary() {
  const date = route.value[1] || today.value;
  if (route.value[2] === "nutrition") return <Nutrition date={date} />;
  const dm = dayModel(date);
  const d = dm.d;
  const isToday = date === today.value;
  const planned = plannedFor(date).filter((x) => !d.entries.some((e) => e.src === "mmc" && e.ref?.startsWith(x.sku)));
  const complete = isComplete(d, today.value);

  return (
    <div>
      <div class="datebar">
        <button class="btn ghost" onClick={() => go("diary", addDays(date, -1))} aria-label="Previous day">{"<"}</button>
        <b>{isToday ? "Today" : fmtDay(date)}</b>
        <button class="btn ghost" onClick={() => go("diary", addDays(date, 1))} aria-label="Next day">{">"}</button>
      </div>

      <div class="card">
        <div class="tiny" style="margin-bottom:6px">{EU() === "kJ" ? "Kilojoules" : "Calories"} remaining</div>
        <div class="formula" aria-label="Goal minus food plus exercise equals remaining">
          <div><b>{E(dm.goal)}</b><span>Goal</span></div><div class="op">-</div>
          <div><b>{E(dm.food)}</b><span>Food</span></div><div class="op">+</div>
          <div><b>{E(dm.exercise)}</b><span>Exercise</span></div><div class="op">=</div>
          <div class={`rem${dm.remaining < 0 ? " over" : ""}`}><b>{E(dm.remaining)}</b><span>Remaining</span></div>
        </div>
      </div>

      {MEALS.map((name, mi) => {
        const es = d.entries.filter((e) => e.meal === mi);
        const tot = es.reduce((a, e) => a + kc(e.n), 0);
        const mv = es.reduce((a, e) => a.map((x, i) => (x ?? 0) + (e.n[i] ?? 0)) as Vec, KEYS.map(() => 0) as Vec);
        const pk = (k: "c" | "f" | "p", f: number) => (tot > 0 ? Math.round((val(mv, k) * f) / tot * 100) : 0);
        const plan = planned.filter((x) => x.meal === mi);
        const goalMeal = (dm.goal + dm.exercise) * (tset.value.mealSplit[mi] ?? 0.25);
        return (
          <section class="mealcard" key={mi} aria-label={name}>
            <div class="mh">
              <h3>{name}</h3>
              <span class="kc">{E(tot)} <span class="tiny">of {E(goalMeal)}</span></span>
            </div>
            <div class="mm">{tot > 0 ? `Carbs ${pk("c", 4)}%, Fat ${pk("f", 9)}%, Protein ${pk("p", 4)}%` : "\u00a0"}</div>
            {es.map((e) => (
              <button class="entry" key={e.id} onClick={() => editEntry(date, e)}>
                <span class="grow"><span class="nm">{e.name}</span><span class="sub">{[e.brand, amountText(e)].filter(Boolean).join(", ")}</span></span>
                <span class="kc">{E(kc(e.n))}</span>
              </button>
            ))}
            {plan.map((x) => (
              <div class="entry" key={x.sku} style="cursor:default">
                <span class="grow"><span class="nm muted">Planned: {x.name}</span><span class="sub">{MMC_KIND_LABEL[x.kind]}</span></span>
                <button class="btn small" onClick={() => { addEntries(date, [{ id: rid(), meal: mi, name: x.name, brand: MMC_KIND_LABEL[x.kind], src: "mmc", ref: `${x.sku}:${x.kind}`, qty: 1, unit: "serve", n: planEntryVec(x.sku, x.kind) }]); say("Added"); }}>Add</button>
              </div>
            ))}
            <div class="addlink">
              <a href={`#/add/${date}/${mi}`}>Add food</a>
              <button class="dots-btn" onClick={() => mealMenu(date, mi)} aria-label={`${name} options`}>...</button>
            </div>
          </section>
        );
      })}

      <Exercise date={date} />
      <Water date={date} />

      <div class="pillrow">
        <a class="btn" href={`#/diary/${date}/nutrition`}>Nutrition</a>
        <button class="btn" onClick={() => notes(date)}>Notes{d.note ? " (1)" : ""}</button>
      </div>

      <button class={`btn block${complete ? "" : " primary"}`} onClick={() => { editDay(date, (x) => { x.complete = x.complete === true ? null : true; }); buzz("success"); }} aria-pressed={d.complete === true}>
        {d.complete === true ? "Diary complete. Tap to undo" : "Complete diary"}
      </button>
      <p class="tiny" style="margin:8px 0 4px">{complete ? "Counted as a complete day." : "Not counted as complete."} Only complete days feed your burn estimate, so a half-logged day does not drag it down.</p>
      <button class="btn ghost small" style="padding-left:0" aria-pressed={d.complete === false} onClick={() => editDay(date, (x) => { x.complete = x.complete === false ? null : false; })}>{d.complete === false ? "Left out of the estimate. Tap to undo" : "I missed things today: leave this day out"}</button>
    </div>
  );
}

function notes(date: string) {
  const N = () => {
    const [t, setTx] = useState(dayModel(date).d.note || "");
    return (
      <div class="stack">
        <textarea rows={4} value={t} placeholder="How training went, how you felt, anything unusual" onInput={(e) => setTx((e.target as HTMLTextAreaElement).value)} aria-label="Notes for the day" />
        <button class="btn primary" onClick={() => { editDay(date, (x) => { x.note = t; }); sheet.value = null; say("Note saved"); }}>Save</button>
      </div>
    );
  };
  sheet.value = { title: "Notes", body: <N /> };
}

export function amountText(e: Entry) {
  const q = Number.isInteger(e.qty) ? e.qty : Math.round(e.qty * 100) / 100;
  if (e.src === "quick") return "Quick add";
  return `${q} x ${e.unit}${e.grams ? ` (${Math.round(e.grams)} g)` : ""}`;
}

function editEntry(date: string, e: Entry) {
  const Ed = () => {
    const [qty, setQty] = useState(String(e.qty));
    const [meal, setMeal] = useState(e.meal);
    const q = parseFloat(qty);
    const ok = q > 0 && q < 100;
    const f = ok ? q / e.qty : 1;
    const v = scale(e.n, f);
    const save = () => {
      replaceEntry(date, { ...e, qty: q, meal, grams: e.grams ? e.grams * f : e.grams, n: v });
      sheet.value = null; say("Updated");
    };
    return (
      <div class="stack">
        <p class="muted">{e.brand ? `${e.brand}. ` : ""}{e.unit}</p>
        <label class="field"><span>Number of {e.unit}</span><input type="number" inputMode="decimal" step="0.25" value={qty} onInput={(x) => setQty((x.target as HTMLInputElement).value)} /></label>
        <div class="chips">{MEALS.map((m, i) => <button key={m} class="chip" aria-pressed={meal === i} onClick={() => setMeal(i)}>{m}</button>)}</div>
        <NutTable v={v} />
        <div class="row">
          <button class="btn primary" disabled={!ok} onClick={save}>Save</button>
          <button class="btn" onClick={() => { addEntries(date, [{ ...structuredClone(e), id: rid() }]); sheet.value = null; say("Added again"); }}>Add again</button>
          <button class="btn" style="color:var(--over)" onClick={() => { removeEntry(date, e.id); sheet.value = null; say("Removed"); }}>Delete</button>
        </div>
      </div>
    );
  };
  sheet.value = { title: e.name, body: <Ed /> };
}

function mealMenu(date: string, meal: number) {
  const d = dayModel(date).d;
  const es = d.entries.filter((e) => e.meal === meal);
  const M = () => {
    const [name, setName] = useState(`${MEALS[meal]} ${fmtDay(date)}`);
    return (
      <div class="stack">
        <button class="btn" onClick={() => { const n = copyMeal(addDays(date, -1), meal, date); sheet.value = null; say(n ? `Copied ${n} item${n > 1 ? "s" : ""}` : "Nothing logged there yesterday"); }}>Copy {MEALS[meal].toLowerCase()} from yesterday</button>
        <button class="btn" onClick={() => { const n = copyMeal(addDays(date, -1), null, date); sheet.value = null; say(n ? `Copied ${n} items` : "Yesterday is empty"); }}>Copy all of yesterday</button>
        <a class="btn" href={`#/add/${date}/${meal}/quick`} onClick={() => (sheet.value = null)}>Quick add calories</a>
        {savedMeals.value.length > 0 && <a class="btn" href={`#/add/${date}/${meal}/meals`} onClick={() => (sheet.value = null)}>Add a saved meal</a>}
        {es.length > 0 && (
          <>
            <label class="field"><span>Save these {es.length} items as a meal</span><input type="text" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
            <button class="btn" onClick={() => { saveMeal({ id: rid(), name: name.trim() || MEALS[meal], entries: es.map((e) => ({ ...e, meal: 0 })) }); sheet.value = null; say("Meal saved"); }}>Save meal</button>
            <button class="btn" style="color:var(--over)" onClick={() => { editDay(date, (x) => { x.entries = x.entries.filter((e) => e.meal !== meal); }); sheet.value = null; say("Cleared"); }}>Clear {MEALS[meal].toLowerCase()}</button>
          </>
        )}
      </div>
    );
  };
  sheet.value = { title: MEALS[meal], body: <M /> };
}

function Exercise({ date }: { date: string }) {
  const dm = dayModel(date);
  const ex = dm.d.exercise || [];
  const g = dm.garmin;
  const credit = tset.value.goal.exerciseCredit;
  const add = () => {
    const A = () => {
      const [n, setN] = useState(""); const [min, setMin] = useState("30"); const [k, setK] = useState("");
      return (
        <div class="stack">
          <label class="field"><span>What</span><input type="text" value={n} placeholder="For example, walk" onInput={(e) => setN((e.target as HTMLInputElement).value)} /></label>
          <div class="grid2">
            <label class="field"><span>Minutes</span><input type="number" inputMode="numeric" value={min} onInput={(e) => setMin((e.target as HTMLInputElement).value)} /></label>
            <label class="field"><span>Calories burned (kcal)</span><input type="number" inputMode="numeric" value={k} onInput={(e) => setK((e.target as HTMLInputElement).value)} /></label>
          </div>
          <p class="tiny">Only add activity the watch did not record. Device and machine calorie figures run high, so a conservative number is better.</p>
          <button class="btn primary" onClick={() => { editDay(date, (x) => { (x.exercise ||= []).push({ id: rid(), name: n || "Exercise", min: +min || 0, kcal: +k || 0, src: "manual" }); }); sheet.value = null; }}>Add</button>
        </div>
      );
    };
    sheet.value = { title: "Add exercise", body: <A /> };
  };
  return (
    <section class="mealcard" id="exercise" aria-label="Exercise">
      <div class="mh" style="margin-bottom:6px"><h3>Exercise</h3><span class="kc">{E(dm.exercise)} <span class="tiny">added</span></span></div>
      {g?.active != null && <div class="entry" style="cursor:default"><span class="grow"><span class="nm">Garmin, whole day</span><span class="sub">{g.steps?.toLocaleString("en-AU") ?? "?"} steps, active {E(g.active)} {EU()}</span></span></div>}
      {ex.map((x) => (
        <div class="entry" key={x.id} style="cursor:default">
          <span class="grow"><span class="nm">{x.name}</span><span class="sub">{x.min} min{x.src === "garmin" ? ", Garmin" : ""}</span></span>
          <span class="kc">{E(x.kcal)}</span>
          {x.src === "manual" && <button class="btn ghost small" onClick={() => editDay(date, (d) => { d.exercise = (d.exercise || []).filter((y) => y.id !== x.id); })} aria-label={`Remove ${x.name}`}>Remove</button>}
        </div>
      ))}
      <p class="tiny">{credit === 0
        ? "Exercise is not added back to your goal. Your goal already comes from what you actually burn, including training, and watch calorie figures can be 30% or more out. Change this in Goals."
        : `${credit * 100}% of activity above your usual level is added back.`}</p>
      <div class="addlink"><button class="lnk" onClick={add}>Add exercise</button><a class="dots-btn" href="#/goals" aria-label="Exercise settings">...</a></div>
    </section>
  );
}

function Water({ date }: { date: string }) {
  const d = dayModel(date).d;
  const w = d.water || 0;
  const goal = tset.value.waterGoal;
  const add = (n: number) => editDay(date, (x) => { x.water = Math.max(0, (x.water || 0) + n); });
  return (
    <section class="mealcard" aria-label="Water">
      <div class="mh"><h3>Water</h3><span class="kc">{(w / 1000).toFixed(2)} <span class="tiny">of {(goal / 1000).toFixed(1)} L</span></span></div>
      <div class="cups" role="group" aria-label="Glasses of water, 250 mL each">
        {Array.from({ length: Math.max(8, Math.ceil(goal / 250)) }, (_, i) => (
          <button key={i} class={(i + 1) * 250 <= w ? "on" : ""} aria-label={`${(i + 1) * 250} mL`} onClick={() => { editDay(date, (x) => { x.water = (i + 1) * 250 === w ? i * 250 : (i + 1) * 250; }); buzz(); }}>{Icon.drop}</button>
        ))}
      </div>
      <div class="addlink"><button class="lnk" onClick={() => { add(250); buzz(); }}>Add water</button><button class="dots-btn" onClick={() => add(-250)} aria-label="Remove 250 mL">-</button></div>
    </section>
  );
}

export function NutTable({ v, targets }: { v: Vec; targets?: Partial<Record<string, [number, "goal" | "limit"]>> }) {
  return (
    <table class="t">
      <thead><tr><th>Nutrient</th><th class="n">Amount</th>{targets && <th class="n">Target</th>}</tr></thead>
      <tbody>
        {KEYS.map((k) => {
          const x = v[IDX[k]];
          const amount = k === "kj" ? (x == null ? "?" : `${E(x / 4.184)} ${EU()}`) : x == null ? "no data" : `${x < 10 ? Math.round(x * 10) / 10 : Math.round(x)} ${UNIT[k]}`;
          const t = targets?.[k];
          const bad = t && x != null && (t[1] === "limit" ? x > t[0] : false);
          return <tr key={k}><td>{LABEL[k]}</td><td class={`n${bad ? " bad" : ""}`}>{amount}</td>{targets && <td class="n">{t ? `${t[1] === "limit" ? "under " : ""}${k === "kj" ? E(t[0] / 4.184) : t[0].toLocaleString("en-AU")} ${k === "kj" ? EU() : UNIT[k]}` : ""}</td>}</tr>;
        })}
      </tbody>
    </table>
  );
}

function Nutrition({ date }: { date: string }) {
  const dm = dayModel(date);
  const t = model.value.t;
  const n = dm.d.entries.length;
  const missing = KEYS.filter((k) => dm.d.entries.some((e) => e.n[IDX[k]] == null));
  const sat = val(dm.v, "sf") + val(dm.v, "tf");
  const pctSat = dm.food ? (sat * 9 * 100) / dm.food : 0;
  return (
    <div>
      <button class="btn ghost" style="padding-left:0" onClick={() => go("diary", date)}>Back to diary</button>
      <h1>Nutrition, {date === today.value ? "today" : fmtDay(date)}</h1>
      <div class="card stack">
        <p>Saturated plus trans fat is <strong>{pctSat.toFixed(1)}%</strong> of energy today (cap {t.satPct}%).</p>
        <NutTable v={dm.v} targets={{ kj: [Math.round(t.kcal * 4.184), "goal"], p: [t.p, "goal"], f: [t.f, "goal"], c: [t.c, "goal"], fb: [t.fibre, "goal"], na: [t.sodium, "limit"], chol: [t.cholRef, "limit"], tf: [t.transMaxG, "limit"], sf: [t.satMaxG, "limit"] }} />
        {missing.length > 0 && <p class="tiny">Some of your {n} items have no data for: {missing.map((k) => LABEL[k].toLowerCase()).join(", ")}. Totals for those are a floor, not the full amount.</p>}
      </div>
    </div>
  );
}
