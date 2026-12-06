import { useState } from "preact/hooks";
import { dailyWeights, dayList, garmin, garminList, garminRaw, removeWeight, tset, weights } from "../track/db";
import { addDays, dayKcal, dayVec, fmtRate, habits, isComplete, KCAL_PER_KG, rate, trend, watchBias } from "../track/engine";
import { E, EU, model, today } from "../track/model";
import { IDX, KEYS, LABEL, UNIT, val } from "../track/nutrients";
import { BarChart, Dots7, LineChart, short } from "../track/widgets";
import { go, route, sheet, Tag } from "../ui";
import { weekStart } from "../logic/dates";
import { weighIn } from "./Today";

const TABS: [string, string][] = [["weight", "Weight"], ["energy", "Energy"], ["nutrients", "Nutrients"], ["habits", "Habits"], ["garmin", "Garmin"]];

export function Progress() {
  const tab = route.value[1] || "weight";
  return (
    <div>
      <div class="subnav" role="tablist">{TABS.map(([k, l]) => <a key={k} class="chip" role="tab" href={`#/progress/${k}`} aria-pressed={tab === k} style="display:inline-flex;align-items:center;text-decoration:none;color:inherit">{l}</a>)}</div>
      {tab === "weight" && <Weight />}
      {tab === "energy" && <Energy />}
      {tab === "nutrients" && <Nutrients />}
      {tab === "habits" && <Habits />}
      {tab === "garmin" && <Garmin />}
    </div>
  );
}

const RANGES: [string, number][] = [["1 month", 30], ["3 months", 91], ["6 months", 182], ["1 year", 365], ["All", 100000]];

function Weight() {
  const [r, setR] = useState(91);
  const t = trend(dailyWeights.value);
  const from = addDays(today.value, -r);
  const pts = t.filter((p) => p.date >= from);
  const first = pts[0], last = pts[pts.length - 1];
  const r14 = rate(dailyWeights.value, today.value, 14);
  const r28 = rate(dailyWeights.value, today.value, 28);
  return (
    <div>
      <div class="card stack">
        <div class="meal-h"><h2>Weight</h2><button class="btn small primary" onClick={() => weighIn(today.value)}>Weigh in</button></div>
        <div class="chips">{RANGES.map(([l, d]) => <button key={l} class="chip" aria-pressed={r === d} onClick={() => setR(d)}>{l}</button>)}</div>
        <LineChart pts={pts.map((p) => ({ x: p.date, y: p.kg, y2: p.trend }))} label="Scale weight and trend" unit="kg" dotsLabel="Scale" lineLabel="Trend" h={200} />
        {first && last && (
          <div class="kv">
            <div><b class="kpi">{last.trend.toFixed(1)} kg</b><div class="tiny">Trend now</div></div>
            <div><b class="kpi">{(last.trend - first.trend > 0 ? "+" : "") + (last.trend - first.trend).toFixed(1)} kg</b><div class="tiny">Since {short(first.date)}</div></div>
            <div><b class="kpi">{r14.kgWeek == null ? "Need data" : fmtRate(r14.kgWeek).replace(" a week", "")}</b><div class="tiny">a week, 2 weeks</div></div>
            <div><b class="kpi">{r28.kgWeek == null ? "Need data" : fmtRate(r28.kgWeek).replace(" a week", "")}</b><div class="tiny">a week, 4 weeks</div></div>
          </div>
        )}
        <p class="tiny">The trend is a 10% a day moving average. Daily scale weight moves 1 to 2 kg with water, salt, carbohydrate and gut content, so only the trend is used for decisions. <Tag c="derived" /></p>
      </div>
      <div class="card">
        <h3>Weigh-ins</h3>
        <ul class="list">
          {[...weights.value].reverse().slice(0, 60).map((w) => (
            <li key={w.date + w.src}><div class="item">
              <span class="grow"><span class="t">{w.kg.toFixed(1)} kg</span><br /><span class="s">{short(w.date)} {w.date.slice(0, 4)}{w.src === "garmin" ? ", Garmin scale" : ""}{w.fat ? `, body fat ${w.fat.toFixed(1)}%` : ""}</span></span>
              <button class="btn ghost small" onClick={() => removeWeight(w.date, w.src)} aria-label={`Delete weigh-in ${w.date}`}>Delete</button>
            </div></li>
          ))}
        </ul>
        {!weights.value.length && <p class="muted">No weigh-ins yet.</p>}
      </div>
    </div>
  );
}

function Energy() {
  const m = model.value;
  const e = m.exp;
  const bias = watchBias(e);
  const from = addDays(today.value, -28);
  const days = dayList.value.filter((d) => d.date >= from && d.date < today.value);
  const pts = Array.from({ length: 28 }, (_, i) => addDays(today.value, -28 + i)).map((d) => {
    const day = days.find((x) => x.date === d);
    return { x: d, y: day && isComplete(day, today.value) ? dayKcal(day) : null };
  });
  const prior = e.priorSource === "garmin" ? "Garmin total calories, 28-day average" : e.priorSource === "formula" ? "Mifflin-St Jeor formula times your activity level" : "body weight times 31";
  return (
    <div>
      <div class="card stack">
        <h2>What you burn</h2>
        <div class="kv">
          <div><b class="kpi">{E(e.kcal)}</b><div class="tiny">Estimate used, {EU()} a day</div></div>
          <div><b class="kpi">{e.observed == null ? "Not yet" : E(e.observed)}</b><div class="tiny">From your intake and weight</div></div>
          <div><b class="kpi">{E(e.prior)}</b><div class="tiny">Starting estimate</div></div>
          <div><b class="kpi">{Math.round(e.confidence * 100)}%</b><div class="tiny">Weight on your data</div></div>
        </div>
        <div class="meter"><span class="nm">Confidence</span><span class="vl">{e.intakeDays} complete days, {e.weighDays} weigh-ins in 28</span><div class="tr"><div class="fl" style={{ width: `${e.confidence * 100}%` }} /></div></div>
        {e.notes.map((n) => <p key={n} class="tiny">{n}</p>)}
        <p class="muted">Starting estimate: {prior}. As complete days and weigh-ins build up, the estimate moves to what your own numbers say: average intake {e.meanIntake == null ? "(not enough days)" : `${E(e.meanIntake)} ${EU()}`}, minus the energy in your trend change {e.kgWeek == null ? "(not enough weigh-ins)" : `(${fmtRate(e.kgWeek)}, about ${E(Math.abs((e.kgWeek / 7) * KCAL_PER_KG))} ${EU()} a day)`}.</p>
        {bias != null && <p><strong>Your watch reads {bias > 1 ? `${Math.round((bias - 1) * 100)}% high` : `${Math.round((1 - bias) * 100)}% low`}</strong> against your own data. That is in line with published validation studies of wrist devices. <Tag c="estimate" /></p>}
        <button class="btn" onClick={method}>How this is worked out</button>
      </div>
      <div class="card stack">
        <h3>Intake, complete days, last 28</h3>
        <BarChart pts={pts} label="Daily intake on complete days" unit={EU()} target={m.t.kcal} />
        <p class="tiny">Dashed line: your current goal. Gaps are days not logged as complete.</p>
      </div>
    </div>
  );
}

function method() {
  sheet.value = { title: "How the numbers are worked out", body: (
    <div class="stack">
      <p><strong>Energy balance.</strong> Over weeks, what you burn equals what you eat minus what is stored or lost. So burn = average intake minus the change in stored energy. The app measures the change from your trend weight over 28 days, at about 7,700 kcal a kg (Hall and Chow 2011, AJCN; Thomas 2013, Int J Obes). Four weeks is needed because water swings hide shorter changes.</p>
      <p><strong>Why not trust the watch.</strong> Validation studies find wrist devices misjudge energy use by 30% or more, more in strength training (O'Driscoll 2020, BJSM; Germini 2022, JMIR). The watch is used as a starting guess and for steps and trends, and gives way to your data.</p>
      <p><strong>Why log complete days only.</strong> People under-report intake, sometimes by a lot (Lichtman 1992, NEJM). Missing days make burn look lower than it is. Mark a day as left out if you know it is incomplete.</p>
      <p><strong>Labels have error too.</strong> Packaged food energy can differ from the label (Jumpertz 2013, Obesity). Because the estimate uses your own logged intake, a consistent bias cancels out: if you under-log by 10%, the estimate is 10% low and your goal is still right relative to what you log.</p>
      <p><strong>Rates.</strong> Targets are a share of body weight a week. Losing 0.5 to 1% a week keeps most muscle in trained people (Helms 2014, JISSN); slower is easier on training (Garthe 2011, IJSNEM).</p>
      <p><strong>Weekly check-in.</strong> One change at a time, at most 200 kcal a day, or 2,000 more steps. Protein stays fixed.</p>
      <p class="tiny">These are estimates. Your GP plan comes first.</p>
    </div>) };
}

function Nutrients() {
  const [n, setN] = useState(7);
  const t = model.value.t;
  const from = addDays(today.value, -n);
  const ds = dayList.value.filter((d) => d.date >= from && d.date < today.value && d.entries.length);
  const avg = (k: (typeof KEYS)[number]) => (ds.length ? ds.reduce((a, d) => a + val(dayVec(d), k), 0) / ds.length : 0);
  const kc = avg("kj") / 4.184;
  const satPct = kc ? ((avg("sf") + avg("tf")) * 9 * 100) / kc : 0;
  const tgt: Partial<Record<string, [number, "goal" | "limit"]>> = { p: [t.p, "goal"], fb: [t.fibre, "goal"], na: [t.sodium, "limit"], sf: [t.satMaxG, "limit"], chol: [t.cholRef, "limit"], tf: [t.transMaxG, "limit"] };
  const pts = Array.from({ length: n }, (_, i) => addDays(today.value, -n + i)).map((d) => {
    const day = dayList.value.find((x) => x.date === d);
    return { x: d, y: day?.entries.length ? val(dayVec(day), "sf") + val(dayVec(day), "tf") : null };
  });
  return (
    <div>
      <div class="chips" style="margin-bottom:8px">{[7, 14, 28].map((x) => <button key={x} class="chip" aria-pressed={n === x} onClick={() => setN(x)}>{x} days</button>)}</div>
      <div class="card stack">
        <h2>Daily average, {ds.length} logged days</h2>
        <p>Saturated plus trans fat: <strong class={satPct > t.satPct ? "bad" : "good"}>{satPct.toFixed(1)}% of energy</strong> (cap {t.satPct}%).</p>
        <table class="t">
          <thead><tr><th>Nutrient</th><th class="n">Average</th><th class="n">Target</th></tr></thead>
          <tbody>{KEYS.map((k) => {
            const a = avg(k); const g = tgt[k];
            const bad = g && (g[1] === "limit" ? a > g[0] : a < g[0]);
            return <tr key={k}><td>{LABEL[k]}</td><td class={`n${g ? (bad ? " bad" : " good") : ""}`}>{k === "kj" ? `${E(a / 4.184)} ${EU()}` : `${a < 10 ? a.toFixed(1) : Math.round(a)} ${UNIT[k]}`}</td><td class="n">{k === "kj" ? `${E(t.kcal)} ${EU()}` : g ? `${g[1] === "limit" ? "under " : ""}${g[0]} ${UNIT[k]}` : ""}</td></tr>;
          })}</tbody>
        </table>
        <p class="tiny">Averages count only days with food logged. Nutrients with no data in a source count as zero, so treat cholesterol, trans fat and caffeine totals as a floor.</p>
      </div>
      <div class="card"><h3>Saturated plus trans fat by day</h3><BarChart pts={pts} label="Saturated plus trans fat by day" unit="g" target={t.satMaxG} /></div>
    </div>
  );
}

function Habits() {
  const t = model.value.t;
  const g = tset.value.goal;
  const weeks = [0, 1, 2, 3].map((i) => addDays(weekStart(new Date(today.value + "T00:00:00")), -7 * i));
  const rows: [string, keyof ReturnType<typeof habits>, string][] = [
    ["Logged food", "logged", "Any food logged"], ["Protein", "protein", `${t.p} g or more`], ["Fibre", "fibre", `${t.fibre} g or more`],
    ["Saturated fat", "sat", `${t.satMaxG} g or less`], ["Sodium", "sodium", `under ${t.sodium} mg`], ["Weighed in", "weighed", "Daily weigh-in"],
    ["Steps", "steps", `${g.stepGoal.toLocaleString("en-AU")} or more`], ["Water", "water", `${tset.value.waterGoal / 1000} L`],
  ];
  const hs = weeks.map((w) => habits(dayList.value, dailyWeights.value, garminList.value, t, g, w, today.value, tset.value.waterGoal));
  const ws = weeks[0];
  const dayHit = (fn: (d: string) => boolean) => Array.from({ length: 7 }, (_, i) => addDays(ws, i)).map((d) => d <= today.value && fn(d));
  const dv = (d: string) => { const day = dayList.value.find((x) => x.date === d); return day?.entries.length ? dayVec(day) : null; };
  return (
    <div>
      <div class="card stack">
        <div class="meal-h"><h2>This week</h2><span class="tiny">{hs[0].streak} day streak</span></div>
        <div class="hab"><span>Logged food</span><Dots7 on={dayHit((d) => !!dv(d))} label="Logged" /><span class="kpi">{hs[0].logged}/7</span></div>
        <div class="hab"><span>Protein</span><Dots7 on={dayHit((d) => { const v = dv(d); return !!v && val(v, "p") >= t.p * 0.95; })} label="Protein" /><span class="kpi">{hs[0].protein}/7</span></div>
        <div class="hab"><span>Fibre</span><Dots7 on={dayHit((d) => { const v = dv(d); return !!v && val(v, "fb") >= t.fibre; })} label="Fibre" /><span class="kpi">{hs[0].fibre}/7</span></div>
        <div class="hab"><span>Saturated fat</span><Dots7 on={dayHit((d) => { const v = dv(d); return !!v && val(v, "sf") + val(v, "tf") <= t.satMaxG; })} label="Saturated fat in range" /><span class="kpi">{hs[0].sat}/7</span></div>
        <div class="hab"><span>Weighed in</span><Dots7 on={dayHit((d) => dailyWeights.value.some((w) => w.date === d))} label="Weighed in" /><span class="kpi">{hs[0].weighed}/7</span></div>
        <div class="hab"><span>Steps</span><Dots7 on={dayHit((d) => (garmin.value[d]?.steps ?? 0) >= g.stepGoal)} label="Steps" /><span class="kpi">{hs[0].steps}/7</span></div>
      </div>
      <div class="card scroll-x">
        <h3>Last four weeks</h3>
        <table class="t">
          <thead><tr><th>Habit</th>{weeks.map((w) => <th class="n" key={w}>{short(w)}</th>)}</tr></thead>
          <tbody>{rows.map(([l, k, d]) => <tr key={k}><td>{l}<div class="tiny">{d}</div></td>{hs.map((h, i) => <td class="n" key={i}>{h[k]}</td>)}</tr>)}</tbody>
        </table>
        <p class="tiny">Daily weighing and consistent logging are the two habits most linked to lasting weight control in trials (Burke 2011, J Am Diet Assoc; Steinberg 2015, J Acad Nutr Diet).</p>
      </div>
    </div>
  );
}

function Garmin() {
  const gl = garminList.value.slice(-28);
  const s = tset.value;
  if (!gl.length) return (
    <div class="card stack"><h2>No Garmin data yet</h2><p class="muted">Connect your Garmin account to see steps, calories, sleep, heart rate and workouts here.</p><button class="btn primary" onClick={() => go("more", "garmin")}>Connect Garmin</button></div>
  );
  const ser = (k: "steps" | "active" | "total" | "rhr" | "sleepMin" | "hrv" | "bodyBattery" | "stress") => gl.map((g) => ({ x: g.date, y: g[k] ?? null }));
  const has = (k: Parameters<typeof ser>[0]) => gl.some((g) => g[k] != null);
  return (
    <div>
      <p class="tiny">Last sync {s.garmin.lastSync ? s.garmin.lastSync.replace("T", " ").slice(0, 16) : "never"}. <a href="#/more/garmin">Sync settings</a></p>
      {has("steps") && <div class="card"><h3>Steps</h3><BarChart pts={ser("steps")} label="Daily steps" unit="steps" target={s.goal.stepGoal} /></div>}
      {has("active") && <div class="card"><h3>Active calories, watch</h3><BarChart pts={ser("active").map((p) => ({ ...p, y: p.y == null ? null : +E(p.y).replace(/,/g, "") }))} label="Active calories from Garmin" unit={EU()} /></div>}
      {has("rhr") && <div class="card"><h3>Resting heart rate</h3><LineChart pts={ser("rhr").map((p) => ({ x: p.x, y: null, y2: p.y }))} label="Resting heart rate" unit="bpm" lineLabel="Resting heart rate" dp={0} /></div>}
      {has("sleepMin") && <div class="card"><h3>Sleep</h3><BarChart pts={ser("sleepMin").map((p) => ({ ...p, y: p.y == null ? null : p.y / 60 }))} label="Sleep hours" unit="h" target={7} /><p class="tiny">Target line at 7 hours, the adult minimum in sleep guidelines.</p></div>}
      {has("hrv") && <div class="card"><h3>Overnight HRV</h3><LineChart pts={ser("hrv").map((p) => ({ x: p.x, y: null, y2: p.y }))} label="Overnight HRV" unit="ms" lineLabel="HRV" dp={0} /></div>}
      {has("bodyBattery") && <div class="card"><h3>Body Battery, highest</h3><LineChart pts={ser("bodyBattery").map((p) => ({ x: p.x, y: null, y2: p.y }))} label="Body Battery" unit="" lineLabel="Body Battery" dp={0} /></div>}
      <details class="card"><summary style="min-height:44px;display:flex;align-items:center;cursor:pointer">Raw data from Garmin</summary>
        <p class="tiny">Exactly what the Garmin API returned on the last sync, for checking.</p>
        <pre style="white-space:pre-wrap;font-size:11px;max-height:400px;overflow:auto">{JSON.stringify(garminRaw.value, null, 1).slice(0, 60000)}</pre>
      </details>
    </div>
  );
}

export { IDX };
