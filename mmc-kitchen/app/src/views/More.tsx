import { useState } from "preact/hooks";
import { BY_SKU, DATA, ING } from "../data";
import { CAN_DOWNLOAD, CAN_EXPORT_FILE, download, NATIVE, toCSV } from "../logic/csv";
import { fmtDay, fmtLong } from "../logic/dates";
import { slotMeal } from "../logic/plan";
import { DEFAULT_SETTINGS, importState, planFor, state, update, week } from "../store";
import { go, Icon, money, r1, route, sheet } from "../ui";
import { MfpImport, Reminders, Appearance } from "./Extras";
import { dailyWeights, setT, tset } from "../track/db";
import { latestTrend, streak } from "../track/engine";
import { today } from "../track/model";
import { LogForm } from "./Plan";
import { GarminSettings, MyFoods } from "./Connections";
import { dayList, exportTrack, importTrack } from "../track/db";
import { KEYS } from "../track/nutrients";
import { MEALS } from "../track/model";

type Sec = [string, string, string, keyof typeof Icon];
const SECTIONS: Sec[] = [
  ["#/progress", "Progress", "Weight trend, energy, nutrients, habits, Garmin", "progress"],
  ["#/progress/habits", "Weekly report", "This week against your goals", "chart"],
  ["#/goals", "Goals", "Calorie goal, rate, eating style, protein, steps", "flag"],
  ["nutrition", "Nutrition", "Today's full nutrient breakdown", "food"],
  ["foods", "My foods and meals", "Foods you created, scanned or found online", "book"],
  ["garmin", "Apps and devices", "Garmin Connect: steps, calories, sleep, heart rate, weight, workouts", "link"],
  ["mfp", "Import from MyFitnessPal", "Bring in your diary, weights and exercise history", "upload"],
  ["reminders", "Reminders", "Weigh-in, logging and backup reminders", "bell"],
  ["#/discover", "Learn", "Foods that close today's gaps, and how the app works", "today"],
  ["appearance", "Appearance and diary", "Theme, your name, meal goals", "gear"],
  ["log", "Meal log", "What you cooked, ate and skipped, with ratings", "kitchen"],
  ["export", "Export and backup", "CSV, PDF and a full backup file", "shop"],
  ["settings", "Kitchen settings", "Recipes per session, foods you won't eat", "gear"],
  ["evidence", "Evidence", "Every health claim with its tier and source", "book"],
  ["prices", "MMC prices and offers", "What was checked and when", "shop"],
  ["data", "About the data", "Sources, dates and confidence tags", "diary"],
];

function Profile() {
  const s = tset.value;
  const st = streak(dayList.value, today.value);
  const ws = dailyWeights.value;
  const lost = ws.length >= 2 ? (latestTrend(ws.slice(0, 7)) ?? ws[0].kg) - (latestTrend(ws) ?? ws[ws.length - 1].kg) : 0;
  return (
    <div class="profile">
      <div class="avatar" aria-hidden="true">{(s.name || "J").slice(0, 1).toUpperCase()}</div>
      <div class="grow">
        <h2 style="margin:0">{s.name || "Joseph"}</h2>
        <span class="muted"><span style="color:var(--prot)">{Icon.bolt && <span style="display:inline-block;width:14px;height:14px;vertical-align:-2px">{Icon.bolt}</span>}</span> {st} day streak{ws.length >= 2 ? `, ${Math.abs(lost).toFixed(1)} kg ${lost >= 0 ? "lost" : "gained"} (trend)` : ""}</span>
      </div>
    </div>
  );
}

export function More() {
  const sub = route.value[1];
  if (sub === "log") return <Log />;
  if (sub === "export") return <Export />;
  if (sub === "settings") return <Settings />;
  if (sub === "evidence") return <Evidence />;
  if (sub === "prices") return <Prices />;
  if (sub === "data") return <AboutData />;
  if (sub === "garmin") return <GarminSettings />;
  if (sub === "foods") return <MyFoods />;
  if (sub === "mfp") return <MfpImport />;
  if (sub === "reminders") return <Reminders />;
  if (sub === "appearance") return <Appearance />;
  if (sub === "nutrition") { go("diary", today.value, "nutrition"); return null; }
  return (
    <div>
      <Profile />
      <ul class="list card mlist" style="padding:0 14px">
        {SECTIONS.map(([k, t, d, ic]) => <li key={k}><a class="item" href={k.startsWith("#") ? k : `#/more/${k}`}><span class="ic">{Icon[ic]}</span><span class="grow"><span class="t">{t}</span><br /><span class="s">{d}</span></span></a></li>)}
      </ul>
    </div>
  );
}

const Back = () => <button class="btn ghost" style="padding-left:0" onClick={() => go("more")}>Back</button>;

function Log() {
  const log = [...state.value.log].sort((a, b) => b.date.localeCompare(a.date));
  const by: Record<string, { n: number; r: number[]; skipped: number }> = {};
  for (const e of log) {
    const x = (by[e.sku] ||= { n: 0, r: [], skipped: 0 });
    if (e.status === "skipped") x.skipped++; else x.n++;
    if (e.rating) x.r.push(e.rating);
  }
  const top = Object.entries(by).filter(([, x]) => x.r.length).sort((a, b) => avg(b[1].r) - avg(a[1].r)).slice(0, 5);
  const addOther = () => {
    sheet.value = { title: "Log a meal", body: <PickToLog /> };
  };
  return (
    <div>
      <Back />
      <h1>Meal log</h1>
      <p class="muted">Ratings feed the planner: meals you rate well come up more often, and meals from the last 14 days come up less.</p>
      <button class="btn" onClick={addOther} style="margin:8px 0">Log a meal not in the plan</button>
      {top.length > 0 && <div class="card"><h3>Your best rated</h3><ul class="list">{top.map(([sku, x]) => <li key={sku}><a class="item" href={`#/menu/${sku}`}><span class="grow t">{BY_SKU[sku]?.name || sku}</span><span class="s">{r1(avg(x.r))}/5 from {x.r.length}</span></a></li>)}</ul></div>}
      <div class="card">
        <h3>History</h3>
        {!log.length && <p class="muted">Nothing logged yet. Use Log on any meal in the planner.</p>}
        <ul class="list">
          {log.map((e) => (
            <li key={e.id}><div class="item">
              <span class="grow"><span class="t">{BY_SKU[e.sku]?.name || e.sku}</span><br />
                <span class="s">{fmtDay(e.date)}, {e.status}{e.rating ? `, ${e.rating}/5` : ""}{e.note ? `. ${e.note}` : ""}</span></span>
              <button class="btn small" onClick={() => update((s) => { s.log = s.log.filter((x) => x.id !== e.id); })} aria-label="Delete entry">Delete</button>
            </div></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

function PickToLog() {
  const [sku, setSku] = useState<string | null>(null);
  const [q, setQ] = useState("");
  if (sku) return <LogForm sku={sku} date={new Date().toISOString().slice(0, 10)} />;
  const list = DATA.products.filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 40);
  return (
    <div class="stack">
      <input type="search" placeholder="Search meals" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search meals" />
      <ul class="list">{list.map((p) => <li key={p.sku}><button class="item" onClick={() => setSku(p.sku)}><span class="t">{p.name}</span></button></li>)}</ul>
    </div>
  );
}

function Export() {
  const [msg, setMsg] = useState("");
  const plan = planFor(week.value);
  const planCsv = () => toCSV([["date", "meal", "sku", "name", "version", "protein_g", "sat_fat_g", "fibre_g", "energy_kj", "mmc_price"],
    ...plan.slots.map((sku, i) => {
      const p = sku ? BY_SKU[sku] : null;
      const n = p ? (plan.version === "smart" ? p.smart.nut : p.clone.nut) : null;
      return [fmtDay(addDaysIso(plan.week, Math.floor(i / 2))), slotMeal(i), sku, p?.name, plan.version, n?.protein_g, n?.sat_fat_g, n?.fibre_g, n?.energy_kj, p?.mmc.price_serve];
    })]);
  const logCsv = () => toCSV([["date", "sku", "name", "status", "rating", "note"], ...state.value.log.map((e) => [e.date, e.sku, BY_SKU[e.sku]?.name, e.status, e.rating, e.note])]);
  const recipesCsv = () => toCSV([["sku", "name", "category", "version", "ingredient", "grams"],
    ...DATA.products.flatMap((p) => [...p.clone.ing.map(([id, g]) => [p.sku, p.name, p.category, "mmc_copy", ING[id]?.name || id, g]),
      ...p.smart.ing.map(([id, g]) => [p.sku, p.name, p.category, "ldl_smart", ING[id]?.name || id, g])])]);
  const diaryCsv = () => toCSV([["date", "meal", "food", "brand", "source", "quantity", "unit", "grams", ...KEYS],
    ...dayList.value.flatMap((d) => d.entries.map((e) => [d.date, MEALS[e.meal], e.name, e.brand, e.src, e.qty, e.unit, e.grams, ...e.n.map((x) => (x == null ? "" : Math.round(x * 100) / 100))]))]);
  const onImport = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0];
    if (!f) return;
    let text = await f.text();
    let track;
    try { const x = JSON.parse(text); track = x.track; delete x.track; text = JSON.stringify(x); } catch { /* importState reports it */ }
    const err = importState(text);
    if (!err) importTrack(track);
    setMsg(err || "Backup restored.");
  };
  return (
    <div>
      <Back />
      <h1>Export and backup</h1>
      <div class="card stack">
        <h3>CSV</h3>
        <div class="row">
          <button class="btn" onClick={() => download(`plan-${plan.week}.csv`, planCsv())}>This week's plan</button>
          <button class="btn" onClick={() => download("meal-log.csv", logCsv())}>Meal log</button>
          <button class="btn" onClick={() => download("recipes.csv", recipesCsv())}>All recipes</button>
          <button class="btn" onClick={() => download("food-diary.csv", diaryCsv())}>Food diary</button>
        </div>
        <p class="tiny">The shopping list and prep timeline have their own CSV buttons.</p>
      </div>
      {CAN_DOWNLOAD && <div class="card stack">
        <h3>PDF</h3>
        <p class="muted">Open the shopping list, prep timeline or a recipe and use Print or PDF. On a phone, choose Save as PDF in the print screen.</p>
        <div class="row"><button class="btn" onClick={() => go("shop", "all")}>Shopping list</button><button class="btn" onClick={() => go("prep", "sun")}>Prep timeline</button></div>
      </div>}
      <div class="card stack">
        <h3>Backup</h3>
        <p class="muted">Plans, food diary, weights, Garmin data, your foods and settings live on this device only{CAN_EXPORT_FILE ? "" : ", in this browser"}.{NATIVE ? " Uninstalling the app deletes them." : ""} Save a backup now and then.</p>
        <div class="row">
          <button class="btn primary" onClick={() => { download(`fitness-pal-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ ...state.value, track: exportTrack() }), "application/json"); setT((x) => { x.lastBackup = today.value; }); }}>Save backup</button>
          <label class="btn">Restore backup<input type="file" accept="application/json,.json" onChange={onImport} style="display:none" /></label>
        </div>
        <p role="status" class="tiny">{msg}</p>
      </div>
    </div>
  );
}
const addDaysIso = (w: string, n: number) => { const [y, m, d] = w.split("-").map(Number); const x = new Date(y, m - 1, d + n); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; };

function Settings() {
  const s = state.value.settings;
  const [q, setQ] = useState("");
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => update((st) => { st.settings[k] = v; });
  const ingMatches = q.length > 1 ? Object.entries(ING).filter(([id, i]) => i.name.toLowerCase().includes(q.toLowerCase()) && !s.wontEatIng.includes(id)).slice(0, 8) : [];
  return (
    <div>
      <Back />
      <h1>Settings</h1>
      <div class="card stack">
        <label class="field"><span>Protein target, grams a day</span><input type="number" inputMode="numeric" min={60} max={300} value={s.proteinTarget} onChange={(e) => set("proteinTarget", Number((e.target as HTMLInputElement).value) || DEFAULT_SETTINGS.proteinTarget)} /></label>
        <div><div class="tiny">Different recipes per cook session</div>
          <div class="seg" role="group" aria-label="Recipes per session">{[1, 2, 3, 4].map((n) => <button key={n} aria-pressed={s.perSession === n} onClick={() => set("perSession", n)}>{n}</button>)}</div></div>
        <div><div class="tiny">Default version</div>
          <div class="seg" role="group" aria-label="Default version">
            <button aria-pressed={s.version === "smart"} onClick={() => set("version", "smart")}>LDL-smart</button>
            <button aria-pressed={s.version === "clone"} onClick={() => set("version", "clone")}>MMC copy</button>
          </div></div>
      </div>
      <div class="card stack">
        <h3>Ingredients you won't eat</h3>
        <p class="tiny">The planner skips any recipe that uses these.</p>
        <div class="row">{s.wontEatIng.map((id) => <button key={id} class="chip" aria-pressed="true" onClick={() => set("wontEatIng", s.wontEatIng.filter((x) => x !== id))} aria-label={`Remove ${ING[id]?.name}`}>{ING[id]?.name || id} x</button>)}</div>
        <input type="search" placeholder="Add an ingredient" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Find an ingredient" />
        <ul class="list">{ingMatches.map(([id, i]) => <li key={id}><button class="item" onClick={() => { set("wontEatIng", [...s.wontEatIng, id]); setQ(""); }}>{i.name}</button></li>)}</ul>
      </div>
      <div class="card stack">
        <h3>Meals you won't eat</h3>
        {!s.wontEatSku.length && <p class="tiny">None. Use Never plan this meal on any recipe.</p>}
        <div class="row">{s.wontEatSku.map((sku) => <button key={sku} class="chip" aria-pressed="true" onClick={() => set("wontEatSku", s.wontEatSku.filter((x) => x !== sku))}>{BY_SKU[sku]?.name || sku} x</button>)}</div>
      </div>
    </div>
  );
}

function Evidence() {
  return (
    <div>
      <Back />
      <h1>Evidence</h1>
      <p class="muted">Tier A: randomised trials or meta-analysis. Tier B: observational studies plus mechanism. Tier C: mechanism or expert opinion.</p>
      {Object.entries(DATA.claims).map(([id, c]) => (
        <div class="card stack" key={id}>
          <p><span class="tag tier">Tier {c.tier}</span> {c.text}</p>
          <p class="tiny">{c.source}</p>
          {c.url && <a class="btn small ghost" style="padding-left:0" href={c.url} target="_blank" rel="noopener noreferrer">Check the source</a>}
        </div>
      ))}
      <div class="card stack">
        <h3>Never suggested</h3>
        <p>{DATA.meta.excluded.supplements.join(", ")}. A {DATA.meta.excluded.diets.join(", ")} diet.</p>
        <p class="muted">{DATA.meta.excluded.reason}</p>
      </div>
    </div>
  );
}

function Prices() {
  const date = DATA.meta.mmc_checked;
  return (
    <div>
      <Back />
      <h1>MMC prices and offers</h1>
      <div class="banner">{DATA.meta.prices}</div>
      <div class="card stack">
        <h3>Offers, checked {fmtLong(date)}</h3>
        <ul class="list">
          {DATA.offers.map((o) => (
            <li key={o.id} style="padding:8px 0">
              <div class="row between"><strong>{o.label}</strong><span class={`tag ${o.status === "verified" ? "checked" : "estimate"}`}>{o.status}</span></div>
              {o.note && <p class="tiny">{o.note}</p>}
              <a class="tiny" href={o.source_url} target="_blank" rel="noopener noreferrer">Source</a>
            </li>
          ))}
        </ul>
      </div>
      <div class="card">
        <h3>Price history</h3>
        <p class="muted">One MMC snapshot so far ({fmtLong(date)}). Price changes show here after the next weekly run.</p>
      </div>
      <div class="card">
        <h3>Multi-serve packs and bundles</h3>
        <ul class="list">{DATA.bundles.map((b) => <li key={b.sku}><div class="item"><span class="grow t">{b.name}</span><span class="s">{money(b.price)}</span></div></li>)}</ul>
      </div>
    </div>
  );
}

function AboutData() {
  return (
    <div>
      <Back />
      <h1>About the data</h1>
      <div class="card stack">
        <p><span class="tag checked">checked</span> Read directly from the source on the date shown: MMC labels, prices, ingredient lists and offers.</p>
        <p><span class="tag derived">derived</span> Calculated from checked data: home recipe grams fitted to the MMC label, and nutrition from {DATA.meta.afcd}.</p>
        <p><span class="tag estimate">estimate</span> Modelled with known error: sodium of home versions, cooked weights and prep times.</p>
      </div>
      <div class="card stack">
        <p>MMC menu and product pages checked {fmtLong(DATA.meta.mmc_checked)}: {DATA.products.length} products, {DATA.products.filter((p) => p.clone.pass).length} fitted within label tolerance.</p>
        <p>Nutrition: {DATA.meta.afcd}. {Object.keys(ING).length} ingredients in the master list.</p>
        <p>Supermarket prices: not loaded yet.</p>
      </div>
    </div>
  );
}
