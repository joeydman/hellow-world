import { useEffect, useRef, useState } from "preact/hooks";
import { addEntries, byBarcode, custom, deleteMeal, meals as savedMeals, recents, rid, saveCustom, tset, type CustomFood, type Serving } from "../track/db";
import type { Entry } from "../track/engine";
import { amountVec, customToFood, loadFoods, mmcFood, mmcFoods, search, toFood, type Food, type FoodsDb } from "../track/foods";
import { E, EU, MEALS, say, today } from "../track/model";
import { energyFromMacros, fromRecord, KJ_PER_KCAL, scale, val, type Vec } from "../track/nutrients";
import { lookupBarcode, searchOff, searchUsda } from "../track/online";
import { buzz, scanBarcode } from "../track/native";
import { go, Icon, route, sheet, Tag } from "../ui";
import { NutTable } from "./Diary";

let DB: FoodsDb | null = null;

export function AddFood() {
  const date = route.value[1] || today.value;
  const meal = Math.max(0, Math.min(3, parseInt(route.value[2] || "0", 10) || 0));
  const mode = route.value[3] || "";
  const [db, setDb] = useState<FoodsDb | null>(DB);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"recent" | "frequent" | "mine" | "meals" | "mmc">(mode === "meals" ? "meals" : "recent");
  const [sort, setSort] = useState<"recent" | "frequent">("recent");
  const [online, setOnline] = useState<{ q: string; items: CustomFood[]; busy: boolean; err?: string } | null>(null);
  const [code, setCode] = useState("");
  const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (!DB) loadFoods().then((d) => { DB = d; setDb(d); }); }, []);
  useEffect(() => { if (mode === "") inp.current?.focus(); }, [mode]);

  useEffect(() => { if (mode === "scan") { go("add", date, String(meal)); void scan(); } }, [mode]);
  if (mode === "quick") return <QuickAdd date={date} meal={meal} />;
  if (mode === "create") return <CreateFood date={date} meal={meal} barcode={route.value[4]} />;

  const setMeal = (m: number) => go("add", date, String(m), ...(mode ? [mode] : []));
  const results = q.trim().length >= 2 ? search(db, custom.value, q) : [];

  const scan = async () => {
    const r = await scanBarcode();
    if (r.error) { say(r.error); setCode(""); return; }
    if (r.code) await byCode(r.code);
  };
  const byCode = async (c: string) => {
    const mine = byBarcode(c);
    if (mine) { openFood(customToFood(mine), date, meal); return; }
    if (!tset.value.onlineLookup) { go("add", date, String(meal), "create", c); return; }
    say("Looking up the barcode");
    const r = await lookupBarcode(c, today.value);
    if (r.food) { saveCustom(r.food); openFood(customToFood(r.food), date, meal); }
    else { say(r.error || "Not found"); go("add", date, String(meal), "create", c); }
  };
  const goOnline = async () => {
    const term = q.trim();
    setOnline({ q: term, items: [], busy: true });
    try {
      const [a, b] = await Promise.allSettled([searchOff(term, today.value), searchUsda(term, tset.value.usdaKey, today.value)]);
      const items = [...(a.status === "fulfilled" ? a.value : []), ...(b.status === "fulfilled" ? b.value : [])];
      setOnline({ q: term, items, busy: false, err: items.length ? undefined : "Nothing found online, or no connection." });
    } catch { setOnline({ q: term, items: [], busy: false, err: "No connection." }); }
  };

  return (
    <div>
      <div class="addhead">
        <select class="mealsel" value={meal} onChange={(e) => setMeal(Number((e.target as HTMLSelectElement).value))} aria-label="Meal">
          {MEALS.map((m, i) => <option key={m} value={i}>{m}</option>)}
        </select>
      </div>
      <div class="searchbar">
        <span class="sic" aria-hidden="true">{Icon.search}</span>
        <input ref={inp} type="search" placeholder="Search for a food" value={q} onInput={(e) => { setQ((e.target as HTMLInputElement).value); setOnline(null); }} aria-label="Search foods" />
        <button class="scanbtn" onClick={scan} aria-label="Scan a barcode">{Icon.barcode}</button>
      </div>
      {q.trim().length < 2 && (
        <div class="quicktools">
          <button onClick={scan}><span>{Icon.barcode}</span>Barcode scan</button>
          <a href={`#/add/${date}/${meal}/quick`}><span>{Icon.bolt}</span>Quick add</a>
          <a href={`#/add/${date}/${meal}/create`}><span>{Icon.plus}</span>Create food</a>
          <button onClick={() => setTab("meals")}><span>{Icon.food}</span>Saved meals</button>
        </div>
      )}

      {q.trim().length >= 2 ? (
        <>
          {!db && <p class="muted">Loading the food database...</p>}
          <ul class="list card" style="padding:0 14px">
            {results.map((f) => <FoodRow key={f.src + f.ref} f={f} onPick={() => openFood(f, date, meal)} onAdd={() => quickAdd(f, date, meal)} />)}
            {db && !results.length && <li><p class="muted" style="padding:12px 0">No match in the {db.foods.length.toLocaleString("en-AU")} local foods.</p></li>}
          </ul>
          {tset.value.onlineLookup && (!online || online.q !== q.trim()) && <button class="btn" style="width:100%" onClick={goOnline}>Search online for "{q.trim()}"</button>}
          {online && online.q === q.trim() && (
            <div class="card">
              <h3>Online</h3>
              <p class="tiny">Open Food Facts (Australian products) and USDA FoodData Central. Community data can contain errors: check against the label when you can.</p>
              {online.busy && <p class="muted">Searching...</p>}
              {online.err && <p class="muted">{online.err}</p>}
              <ul class="list">{online.items.map((c) => <FoodRow key={c.id} f={customToFood(c)} onPick={() => { saveCustom(c); openFood(customToFood(c), date, meal); }} />)}</ul>
            </div>
          )}
          <details class="card"><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">Type a barcode</summary>
            <div class="row"><input type="text" inputMode="numeric" value={code} placeholder="9300000000000" onInput={(e) => setCode((e.target as HTMLInputElement).value.replace(/\D/g, ""))} aria-label="Barcode number" style="flex:1" /><button class="btn" onClick={() => byCode(code)}>Look up</button></div>
          </details>
        </>
      ) : (
        <>
          <div class="utabs" role="tablist">
            {([["recent", "All"], ["meals", "My Meals"], ["mmc", "My Recipes"], ["mine", "My Foods"]] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={(k === "recent" ? tab === "recent" || tab === "frequent" : tab === k)} onClick={() => setTab(k)}>{l}</button>)}
          </div>
          {(tab === "recent" || tab === "frequent") && (
            <div class="row between" style="margin:6px 0 2px"><h3 style="margin:0">History</h3>
              <select class="sortsel" value={sort} onChange={(e) => { const v = (e.target as HTMLSelectElement).value as "recent" | "frequent"; setSort(v); setTab(v); }} aria-label="Sort history">
                <option value="recent">Most recent</option><option value="frequent">Most often</option>
              </select></div>
          )}
          <Tab tab={tab} date={date} meal={meal} db={db} />
          <details class="card"><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">Type a barcode</summary>
            <div class="row"><input type="text" inputMode="numeric" value={code} placeholder="9300000000000" onInput={(e) => setCode((e.target as HTMLInputElement).value.replace(/\D/g, ""))} aria-label="Barcode number" style="flex:1" /><button class="btn" onClick={() => byCode(code)}>Look up</button></div>
          </details>
        </>
      )}
    </div>
  );
}

function Tab({ tab, date, meal, db }: { tab: string; date: string; meal: number; db: FoodsDb | null }) {
  if (tab === "recent" || tab === "frequent") {
    const rs = [...recents.value].sort((a, b) => (tab === "recent" ? b.last.localeCompare(a.last) || b.count - a.count : b.count - a.count)).slice(0, 40);
    if (!rs.length) return <p class="muted card">Foods you log show up here for one-tap adding.</p>;
    return (
      <ul class="list card" style="padding:0 14px">
        {rs.map((r) => (
          <li key={r.key}><div class="item">
            <button class="grow" style="background:none;border:0;text-align:left;cursor:pointer;min-height:44px;padding:0" onClick={() => reopen(r.e, db, date, meal)}>
              <span class="t">{r.e.name}</span><br /><span class="s">{[`${E(val(r.e.n, "kj") / KJ_PER_KCAL)} ${EU()}`, `${r.e.qty} ${r.e.unit}`, r.e.brand].filter(Boolean).join(", ")}</span>
            </button>
            <button class="addc" aria-label={`Add ${r.e.name}`} onClick={() => { addEntries(date, [{ ...structuredClone(r.e), id: rid(), meal }]); buzz(); say(`Added to ${MEALS[meal].toLowerCase()}`); }}>{Icon.plus}</button>
          </div></li>
        ))}
      </ul>
    );
  }
  if (tab === "mine") {
    if (!custom.value.length) return <p class="muted card">Foods you create, scan or find online are kept here and work offline.</p>;
    return <ul class="list card" style="padding:0 14px">{custom.value.map((c) => <FoodRow key={c.id} f={customToFood(c)} onPick={() => openFood(customToFood(c), date, meal)} onAdd={() => quickAdd(customToFood(c), date, meal)} />)}</ul>;
  }
  if (tab === "meals") {
    if (!savedMeals.value.length) return <p class="muted card">Save a meal from the diary (Options on any meal) to add it here in one tap.</p>;
    return (
      <ul class="list card" style="padding:0 14px">
        {savedMeals.value.map((m) => {
          const k = m.entries.reduce((a, e) => a + val(e.n, "kj") / KJ_PER_KCAL, 0);
          return (
            <li key={m.id}><div class="item">
              <span class="grow"><span class="t">{m.name}</span><br /><span class="s">{m.entries.length} items, {E(k)} {EU()}</span></span>
              <button class="btn ghost small" onClick={() => { deleteMeal(m.id); say("Meal deleted"); }} aria-label={`Delete ${m.name}`}>Delete</button>
              <button class="addc" aria-label={`Add ${m.name}`} onClick={() => { addEntries(date, m.entries.map((e) => ({ ...structuredClone(e), id: rid(), meal }))); buzz(); say("Meal added"); go("diary", date); }}>{Icon.plus}</button>
            </div></li>
          );
        })}
      </ul>
    );
  }
  return <ul class="list card" style="padding:0 14px">{mmcFoods().map((f) => <FoodRow key={f.ref} f={f} onPick={() => openFood(f, date, meal)} onAdd={() => quickAdd(f, date, meal)} />)}</ul>;
}

function FoodRow({ f, onPick, onAdd }: { f: Food; onPick: () => void; onAdd?: () => void }) {
  const s = f.servings[0];
  const v = f.per100 ? (s ? scale(f.per100, s[1] / 100) : f.per100) : f.perServe!;
  const per = f.per100 ? (s ? s[0] : "100 g") : "1 serve";
  const src = f.src === "a" ? "AUSNUT" : f.src === "f" ? "AFCD" : f.src === "mmc" ? f.brand : f.src === "off" ? "Open Food Facts" : f.src === "usda" ? "USDA" : "My food";
  return (
    <li><div class="item">
      <button class="grow" style="background:none;border:0;text-align:left;cursor:pointer;min-height:44px;padding:0;color:inherit" onClick={onPick}>
        <span class="t">{f.name}</span><br /><span class="s">{[`${E(val(v, "kj") / KJ_PER_KCAL)} ${EU()}`, per, f.src !== "mmc" ? f.brand : null, src].filter(Boolean).join(", ")}</span>
      </button>
      {onAdd && <button class="addc" aria-label={`Add ${f.name}`} onClick={onAdd}>{Icon.plus}</button>}
    </div></li>
  );
}

/** One tap add at the first listed serving, as MyFitnessPal's blue plus does. */
function quickAdd(f: Food, date: string, meal: number) {
  const s: Serving = f.per100 ? (f.servings[0] || ["100 g", 100]) : ["1 serve", f.servings[0]?.[1] || 0];
  const grams = f.per100 ? s[1] : null;
  addEntries(date, [{ id: rid(), meal, name: f.name, brand: f.brand, src: f.src, ref: f.ref, qty: 1, unit: s[0].replace(/^1 /, ""), grams, n: amountVec(f, grams, 1) }]);
  buzz(); say(`Added to ${MEALS[meal].toLowerCase()}`);
}

function reopen(e: Entry, db: FoodsDb | null, date: string, meal: number) {
  let f: Food | undefined;
  if (e.src === "mmc" && e.ref) f = mmcFood(e.ref);
  else if ((e.src === "a" || e.src === "f") && db && e.ref) { const row = db.foods.find((r) => r[0] === e.ref); if (row) f = toFood(db, row); }
  else if (e.ref) { const c = custom.value.find((x) => x.id === e.ref); if (c) f = customToFood(c); }
  if (!f) f = { src: e.src, ref: e.ref || e.name, name: e.name, brand: e.brand, per100: null, perServe: scale(e.n, 1 / e.qty), servings: [[e.unit, (e.grams || 0) / e.qty]], basis: "As you last logged it" };
  openFood(f, date, meal);
}

/** Serving picker and add. */
export function openFood(f: Food, date: string, meal: number) {
  const opts: Serving[] = f.per100 ? [...f.servings, ["100 g", 100], ["1 g", 1]] : [["1 serve", f.servings[0]?.[1] || 0]];
  const F = () => {
    const [si, setSi] = useState(0);
    const [qty, setQty] = useState(opts[si][0] === "1 g" ? "100" : "1");
    const [m, setM] = useState(meal);
    const q = parseFloat(qty);
    const ok = q > 0 && q < 5000;
    const grams = f.per100 ? opts[si][1] * (ok ? q : 0) : null;
    const v: Vec = amountVec(f, grams, ok ? q : 0);
    const unit = opts[si][0].replace(/^1 /, "");
    const add = () => {
      addEntries(date, [{ id: rid(), meal: m, name: f.name, brand: f.brand, src: f.src, ref: f.ref, qty: q, unit, grams, n: v }]);
      buzz(); sheet.value = null; say(`Added to ${MEALS[m].toLowerCase()}`); go("diary", date);
    };
    return (
      <div class="stack">
        <p class="muted">{f.brand ? `${f.brand}. ` : ""}{f.basis}{f.deriv ? ` (${f.deriv})` : ""} {f.src === "mmc" && f.ref.endsWith("bought") ? <Tag c="checked" /> : f.src === "off" || f.src === "usda" ? <Tag c="estimate" /> : <Tag c="derived" />}</p>
        {opts.length > 1 && (
          <label class="field"><span>Serving</span>
            <select value={si} onChange={(e) => { const i = +(e.target as HTMLSelectElement).value; setSi(i); setQty(opts[i][0] === "1 g" ? "100" : "1"); }}>
              {opts.map((o, i) => <option key={i} value={i}>{o[0]}{o[0] !== "1 g" && o[0] !== "100 g" ? ` (${Math.round(o[1])} g)` : ""}</option>)}
            </select>
          </label>
        )}
        <label class="field"><span>{opts[si][0] === "1 g" ? "Grams" : "Number of servings"}</span><input type="number" inputMode="decimal" step={opts[si][0] === "1 g" ? "1" : "0.25"} value={qty} onInput={(e) => setQty((e.target as HTMLInputElement).value)} /></label>
        <div class="chips">{MEALS.map((x, i) => <button key={x} class="chip" aria-pressed={m === i} onClick={() => setM(i)}>{x}</button>)}</div>
        <div class="eq">
          <div><b>{E(val(v, "kj") / KJ_PER_KCAL)}</b><span>{EU()}</span></div>
          <div><b>{Math.round(val(v, "p"))} g</b><span>Protein</span></div>
          <div><b>{Math.round(val(v, "c"))} g</b><span>Carbs</span></div>
          <div><b>{Math.round(val(v, "f"))} g</b><span>Fat</span></div>
        </div>
        <button class="btn primary" disabled={!ok} onClick={add}>Add{grams != null && ok ? ` ${Math.round(grams)} g` : ""}</button>
        <details><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">All nutrients</summary><NutTable v={v} /></details>
        {f.url && <p class="tiny"><a href={f.url} target="_blank" rel="noopener noreferrer">Open the source</a></p>}
      </div>
    );
  };
  sheet.value = { title: f.name, body: <F /> };
}

function QuickAdd({ date, meal }: { date: string; meal: number }) {
  const [k, setK] = useState(""); const [p, setP] = useState(""); const [c, setC] = useState(""); const [fat, setF] = useState("");
  const [sf, setSf] = useState(""); const [fb, setFb] = useState(""); const [name, setName] = useState("");
  const n = (x: string) => (x.trim() === "" ? null : parseFloat(x));
  const kcal = n(k) ?? (n(p) != null || n(c) != null || n(fat) != null ? energyFromMacros(n(p) || 0, n(fat) || 0, n(c) || 0, n(fb) || 0) / KJ_PER_KCAL : null);
  const kj = kcal == null ? null : tset.value.unit === "kJ" && n(k) != null ? (n(k) as number) : kcal * KJ_PER_KCAL;
  const save = () => {
    if (kj == null) { say("Enter energy or macros"); return; }
    addEntries(date, [{ id: rid(), meal, name: name.trim() || "Quick add", src: "quick", qty: 1, unit: "entry", n: fromRecord({ kj, p: n(p), c: n(c), f: n(fat), sf: n(sf), fb: n(fb) }) }]);
    say("Added"); go("diary", date);
  };
  return (
    <div class="card stack">
      <h2>Quick add to {MEALS[meal].toLowerCase()}</h2>
      <label class="field"><span>Name (optional)</span><input type="text" value={name} onInput={(e) => setName((e.target as HTMLInputElement).value)} /></label>
      <label class="field"><span>Energy ({EU()})</span><input class="big-input" type="number" inputMode="numeric" value={k} onInput={(e) => setK((e.target as HTMLInputElement).value)} /></label>
      <div class="grid2">
        <label class="field"><span>Protein (g)</span><input type="number" inputMode="decimal" value={p} onInput={(e) => setP((e.target as HTMLInputElement).value)} /></label>
        <label class="field"><span>Carbohydrate (g)</span><input type="number" inputMode="decimal" value={c} onInput={(e) => setC((e.target as HTMLInputElement).value)} /></label>
        <label class="field"><span>Fat (g)</span><input type="number" inputMode="decimal" value={fat} onInput={(e) => setF((e.target as HTMLInputElement).value)} /></label>
        <label class="field"><span>Saturated fat (g)</span><input type="number" inputMode="decimal" value={sf} onInput={(e) => setSf((e.target as HTMLInputElement).value)} /></label>
        <label class="field"><span>Fibre (g)</span><input type="number" inputMode="decimal" value={fb} onInput={(e) => setFb((e.target as HTMLInputElement).value)} /></label>
      </div>
      {n(k) == null && kcal != null && <p class="tiny">Energy from macros: about {E(kcal)} {EU()}.</p>}
      <div class="row"><button class="btn primary" onClick={save}>Add</button><button class="btn" onClick={() => go("add", date, String(meal))}>Cancel</button></div>
    </div>
  );
}

/** Label entry. Australian panels show both per serve and per 100 g; either works. */
function CreateFood({ date, meal, barcode }: { date: string; meal: number; barcode?: string }) {
  const [f, setF] = useState<Record<string, string>>({ name: "", brand: "", barcode: barcode || "", serveG: "", serveLabel: "1 serve", basis: "100", eu: "kJ" });
  const set = (k: string) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const n = (k: string) => (f[k]?.trim() ? parseFloat(f[k]) : null);
  const fields: [string, string][] = [["e", `Energy (${f.eu})`], ["p", "Protein (g)"], ["f", "Fat, total (g)"], ["sf", "Saturated fat (g)"], ["tf", "Trans fat (g)"], ["c", "Carbohydrate (g)"], ["s", "Sugars (g)"], ["fb", "Dietary fibre (g)"], ["na", "Sodium (mg)"], ["chol", "Cholesterol (mg)"]];
  const save = () => {
    const sg = n("serveG");
    if (!f.name.trim()) { say("Add a name"); return; }
    if (n("e") == null) { say("Add energy from the label"); return; }
    if (f.basis === "serve" && !sg) { say("Add the serving size in grams"); return; }
    const factor = f.basis === "serve" ? 100 / (sg as number) : 1;
    const kj = (n("e") as number) * (f.eu === "kcal" ? KJ_PER_KCAL : 1);
    const per100 = scale(fromRecord({ kj, p: n("p"), f: n("f"), sf: n("sf"), tf: n("tf"), c: n("c"), s: n("s"), fb: n("fb"), na: n("na"), chol: n("chol") }), factor);
    const c: CustomFood = { id: `c:${rid()}`, name: f.name.trim(), brand: f.brand.trim() || undefined, barcode: f.barcode || undefined, per100,
      servings: sg ? [[`1 ${f.serveLabel.replace(/^1 /, "") || "serve"} (${sg} g)`, sg]] : [], src: "custom", checked: today.value, basis: "label" };
    saveCustom(c);
    say("Food saved");
    go("add", date, String(meal));
    setTimeout(() => openFood(customToFood(c), date, meal), 50);
  };
  return (
    <div class="card stack">
      <h2>Create a food from its label</h2>
      <label class="field"><span>Name</span><input type="text" value={f.name} onInput={set("name")} /></label>
      <div class="grid2">
        <label class="field"><span>Brand (optional)</span><input type="text" value={f.brand} onInput={set("brand")} /></label>
        <label class="field"><span>Barcode (optional)</span><input type="text" inputMode="numeric" value={f.barcode} onInput={set("barcode")} /></label>
        <label class="field"><span>Serving size (g or mL)</span><input type="number" inputMode="decimal" value={f.serveG} onInput={set("serveG")} /></label>
        <label class="field"><span>Serving name</span><input type="text" value={f.serveLabel} onInput={set("serveLabel")} /></label>
      </div>
      <div class="row">
        <div class="seg" role="group" aria-label="Values are per"><button aria-pressed={f.basis === "100"} onClick={() => setF({ ...f, basis: "100" })}>Per 100 g</button><button aria-pressed={f.basis === "serve"} onClick={() => setF({ ...f, basis: "serve" })}>Per serve</button></div>
        <div class="seg" role="group" aria-label="Energy unit"><button aria-pressed={f.eu === "kJ"} onClick={() => setF({ ...f, eu: "kJ" })}>kJ</button><button aria-pressed={f.eu === "kcal"} onClick={() => setF({ ...f, eu: "kcal" })}>kcal</button></div>
      </div>
      <div class="grid2">{fields.map(([k, l]) => <label class="field" key={k}><span>{l}</span><input type="number" inputMode="decimal" value={f[k] || ""} onInput={set(k)} /></label>)}</div>
      <p class="tiny">Australian labels give energy in kJ. Leave a box empty if the label does not list it; it is then shown as no data rather than zero.</p>
      <div class="row"><button class="btn primary" onClick={save}>Save food</button><button class="btn" onClick={() => go("add", date, String(meal))}>Cancel</button></div>
    </div>
  );
}
