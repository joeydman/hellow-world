import { useState } from "preact/hooks";
import { addEntries, dailyWeights, dayList, garminList, rid, setT, setWeight, tset } from "../track/db";
import { addDays, checkIn, dayVec, fmtRate, gaps, habits, MACRO_PRESETS, PRESETS, trend, type Targets } from "../track/engine";
import { dayModel, E, EU, model, plannedFor, planEntryVec, say, today } from "../track/model";
import { IDX, LABEL, UNIT, val } from "../track/nutrients";
import { Carousel, Meter, Ring, LineChart } from "../track/widgets";
import { go, Icon, sheet, Tag } from "../ui";
import { weekStart } from "../logic/dates";
import { MMC_KIND_LABEL } from "../track/foods";

const MACRO_LABEL: Record<string, string> = Object.fromEntries(Object.entries(MACRO_PRESETS).map(([k, x]) => [k, (x as { label: string }).label]));

export function Today() {
  const date = today.value;
  const m = model.value;
  const dm = dayModel(date);
  const t = m.t;
  const s = tset.value;
  const v = dm.v;
  const over = dm.remaining < 0;
  const g = dm.garmin;

  return (
    <div>
      {!s.setupDone && (
        <div class="card stack" style="border-color:var(--accent)">
          <h2>Set your goal</h2>
          <p class="muted">Two minutes: height, the rate you want, and how you like to eat. Targets then adjust to your own data over the first four weeks.</p>
          <button class="btn primary" onClick={() => go("goals")}>Set up goals</button>
        </div>
      )}

      <BackupNudge />
      <div class="card-h" style="margin-top:-4px"><span class="sub">{s.goal.preset === "recomp" ? "Recomposition" : PRESETS[s.goal.preset].label}, {MACRO_LABEL[s.goal.macro] || "Balanced"}</span><a class="btn ghost small" href="#/goals">Edit</a></div>
      <Carousel labels={["Calories", "Macros", "Heart healthy"]}>
        <a class="card" href={`#/diary/${date}`} style="display:block;text-decoration:none;color:inherit">
          <div class="card-h"><h2>Calories</h2><span class="sub">Remaining = Goal - Food + Exercise</span></div>
          <div class="hero">
            <Ring frac={dm.food / Math.max(1, dm.goal + dm.exercise)} over={over}>
              <b class={over ? "bad" : ""}>{E(Math.abs(dm.remaining))}</b><span>{over ? "Over" : "Remaining"}</span>
            </Ring>
            <div class="legrow">
              <div><span class="ic">{Icon.flag}</span><div><span>Base goal</span><br /><b>{E(dm.goal)}</b></div></div>
              <div><span class="ic">{Icon.food}</span><div><span>Food</span><br /><b>{E(dm.food)}</b></div></div>
              <div><span class="ic">{Icon.flame}</span><div><span>Exercise</span><br /><b>{E(dm.exercise)}</b></div></div>
            </div>
          </div>
          <p class="tiny" style="margin-top:10px">Base goal = your estimated burn {E(m.exp.kcal)} {EU()} {m.exp.confidence >= 0.6 ? "from your own data" : "(still learning)"} {PRESETS[s.goal.preset].pct === 0 ? "" : `${PRESETS[s.goal.preset].pct < 0 ? "minus" : "plus"} ${E(Math.abs(t.rateKgWeek * 7700 / 7))} for ${PRESETS[s.goal.preset].label.toLowerCase()}`}{m.offset ? `, check-in change ${m.offset > 0 ? "+" : ""}${E(m.offset)}` : ""}.</p>
        </a>
        <a class="card" href={`#/diary/${date}/nutrition`} style="display:block;text-decoration:none;color:inherit">
          <div class="card-h"><h2>Macros</h2><span class="sub">grams eaten of goal</span></div>
          <div class="macro-ring">
            {([["Carbohydrate", "c", t.c, "var(--carb)"], ["Fat", "f", t.f, "var(--fat)"], ["Protein", "p", t.p, "var(--prot)"]] as const).map(([nm, k, tg, col]) => (
              <div key={k}>
                <Ring frac={val(v, k) / Math.max(1, tg)} stroke={col}><b>{Math.round(val(v, k))}</b><span>/{Math.round(tg)} g</span></Ring>
                <span class="tiny" style={`color:${col};font-weight:700`}>{nm}</span><br />
                <span class="tiny">{Math.max(0, Math.round(tg - val(v, k)))} g left</span>
              </div>
            ))}
          </div>
        </a>
        <div class="card">
          <div class="card-h"><h2>Heart healthy</h2><button class="btn ghost small" onClick={heartInfo}>Why these</button></div>
          <Meter name="Saturated plus trans fat" v={val(v, "sf") + val(v, "tf")} target={t.satMaxG} unit="g" kind="limit" dp={1} />
          <Meter name="Fibre" v={val(v, "fb")} target={t.fibre} unit="g" />
          <Meter name="Sodium" v={v[12]} target={t.sodium} unit="mg" kind="limit" />
          <Meter name="Cholesterol" v={v[7]} target={t.cholRef} unit="mg" kind="limit" note="(reference)" />
        </div>
      </Carousel>

      <Gaps />

      <div class="tiles2">
        <a class="tile" href="#/progress/garmin">
          <span class="th">Steps <i style="color:var(--fat)">{Icon.steps}</i></span>
          <b>{g?.steps != null ? g.steps.toLocaleString("en-AU") : "--"}</b>
          <span>Goal: {s.goal.stepGoal.toLocaleString("en-AU")} steps</span>
          <div class="mini"><div style={{ width: `${Math.min(100, ((g?.steps ?? 0) / s.goal.stepGoal) * 100)}%` }} /></div>
        </a>
        <a class="tile" href={`#/diary/${date}`}>
          <span class="th">Exercise <i style="color:var(--prot)">{Icon.flame}</i></span>
          <b>{g?.active != null ? E(g.active) : E(dm.exercise)} <small>{EU()}</small></b>
          <span>{g?.active != null ? "Active, from Garmin" : "Logged today"}</span>
          <span>{(dm.d.exercise || []).reduce((a, x) => a + x.min, 0)} min logged</span>
        </a>
        {s.tiles.map((k) => {
          const key = k as keyof typeof IDX;
          const x = v[IDX[key]];
          const tg = TILE_TARGET[k]?.(t);
          return (
            <button class="tile" key={k} onClick={chooseTiles}>
              <span class="th">{LABEL[key]}</span>
              <b>{x == null ? "--" : x < 10 ? (Math.round(x * 10) / 10).toString() : Math.round(x).toLocaleString("en-AU")} <small>{UNIT[key]}</small></b>
              <span>{tg ? `${tg[1] === "limit" ? "Limit" : "Goal"}: ${tg[0].toLocaleString("en-AU")} ${UNIT[key]}` : "Today"}</span>
              {tg && <div class="mini"><div class={tg[1] === "limit" && (x ?? 0) > tg[0] ? "over" : ""} style={{ width: `${Math.min(100, ((x ?? 0) / tg[0]) * 100)}%` }} /></div>}
            </button>
          );
        })}
        <button class="tile addtile" onClick={chooseTiles}><span>{Icon.plus}</span><span>Customise tiles</span></button>
        {g?.sleepMin != null && <a class="tile" href="#/progress/garmin"><span class="th">Sleep</span><b>{Math.floor(g.sleepMin / 60)} h {g.sleepMin % 60} m</b><span>{g.sleepScore != null ? `Score ${g.sleepScore}` : "Last night"}</span></a>}
        {g?.rhr != null && <a class="tile" href="#/progress/garmin"><span class="th">Resting heart rate</span><b>{g.rhr} <small>bpm</small></b><span>Garmin</span></a>}
      </div>

      <CheckInCard />
      <Planned date={date} />
      <HabitsCard />
      <WeightSpark />
      <DiscoverGrid />
      {!s.garmin.key && <div class="card stack"><h3>Connect Garmin</h3><p class="muted">Steps, calories burned, sleep, resting heart rate and your workouts, synced from Garmin Connect.</p><button class="btn" onClick={() => go("more", "garmin")}>Connect</button></div>}
    </div>
  );
}

function BackupNudge() {
  const s = tset.value;
  const n = s.reminders.backupDays;
  if (!n || dayList.value.length < 3) return null;
  const last = s.lastBackup;
  if (last && last > addDays(today.value, -n)) return null;
  return <a class="banner" href="#/more/export" style="display:block;text-decoration:none">{last ? `Last backup ${last}.` : "No backup yet."} Your diary is only on this phone. Tap to save a backup.</a>;
}

function heartInfo() {
  sheet.value = { title: "Heart targets", body: (
    <div class="stack">
      <p><strong>Saturated plus trans fat</strong> is the dietary change with the clearest effect on LDL. The cap follows your eating style in Goals: 7% of energy for Heart healthy, 10% otherwise (NHMRC, WHO). <Tag c="checked" /></p>
      <p><strong>Fibre</strong> 30 g a day is the NHMRC adequate intake for men. Soluble fibre (oats, barley, legumes, psyllium) lowers LDL a little more.</p>
      <p><strong>Sodium</strong> under 2,000 mg is the NHMRC suggested dietary target for blood pressure.</p>
      <p><strong>Cholesterol</strong> in food has a smaller effect on blood LDL than saturated fat for most people, so 300 mg is shown as a reference, not a hard limit.</p>
      <p><strong>Trans fat</strong> under 1% of energy (WHO). Most Australian foods are low, but some baked and fried foods are not.</p>
      <p class="tiny">These support, not replace, the plan you have with your GP.</p>
    </div>) };
}

export function weighIn(date: string) {
  const W = () => {
    const last = dailyWeights.value.filter((w) => w.date <= date).slice(-1)[0];
    const [kg, setKg] = useState(last ? last.kg.toFixed(1) : "83.0");
    const [d, setD] = useState(date);
    const save = () => {
      const x = parseFloat(kg);
      if (!(x > 30 && x < 300)) { say("Enter a weight between 30 and 300 kg"); return; }
      setWeight({ date: d, kg: Math.round(x * 10) / 10, src: "manual" });
      sheet.value = null; say("Weight saved");
    };
    const step = (n: number) => setKg((Math.round((parseFloat(kg || "0") + n) * 10) / 10).toFixed(1));
    return (
      <div class="stack">
        <div class="row" style="justify-content:center">
          <button class="btn" onClick={() => step(-0.1)} aria-label="Minus 0.1 kg">-0.1</button>
          <input class="big-input" style="max-width:140px" type="number" inputMode="decimal" step="0.1" value={kg} onInput={(e) => setKg((e.target as HTMLInputElement).value)} aria-label="Weight in kg" />
          <button class="btn" onClick={() => step(0.1)} aria-label="Plus 0.1 kg">+0.1</button>
        </div>
        <label class="field"><span>Date</span><input type="date" value={d} max={today.value} onChange={(e) => setD((e.target as HTMLInputElement).value)} /></label>
        <p class="tiny">Weigh daily, same time, same scale. One reading means little; the 10-day trend is what the app uses.</p>
        <button class="btn primary" onClick={save}>Save</button>
      </div>
    );
  };
  sheet.value = { title: "Weigh in", body: <W /> };
}

function Gaps() {
  const date = today.value;
  const h = new Date().getHours();
  const v = dayModel(date).v;
  const g = gaps(v, model.value.t).filter((x) => x.key !== "kcal" || h >= 12);
  if (!g.length || h < 11) return null;
  return (
    <a class="card" href="#/discover" style="display:block;text-decoration:none;color:inherit">
      <div class="meal-h"><h3>Close today's gaps</h3><span class="btn ghost small">Ideas</span></div>
      <p class="muted">{g.map((x) => `${x.label} ${x.amount.toLocaleString("en-AU")} ${x.unit}`).join(". ")}.</p>
    </a>
  );
}

function CheckInCard() {
  const date = today.value;
  const s = tset.value;
  const c = checkIn(dayList.value, dailyWeights.value, garminList.value, s.goal, date);
  const applied = s.lastCheckIn && s.lastCheckIn > addDays(date, -6);
  const apply = () => {
    setT((x) => {
      if (c.kcalChange) x.goal.offset = (x.goal.offset || 0) + c.kcalChange;
      if (c.stepsChange) x.goal.stepGoal += c.stepsChange;
      x.lastCheckIn = date;
    });
    say("Check-in applied");
  };
  const cls = c.status === "on_track" ? "good" : c.status === "wrong_way" ? "bad" : "";
  return (
    <div class="card stack">
      <div class="meal-h"><h2>Weekly check-in</h2><Tag c="estimate" /></div>
      <p><strong class={cls}>{c.headline}</strong></p>
      <p class="muted">{c.detail}</p>
      <p class="tiny">Logged {Math.round(c.adherence * 7)} of the last 7 days. Goal {fmtRate(c.goalKgWeek)}{c.actualKgWeek != null ? `, trend ${fmtRate(c.actualKgWeek)} over 3 weeks` : ""}.</p>
      {model.value.offsetDropped && <p class="tiny">Your earlier check-in change is now built into the estimate from your own data, so it no longer stacks on top.</p>}
      {(c.kcalChange !== 0 || c.stepsChange !== 0) && (applied
        ? <p class="tiny">Applied this week. Next check-in from {addDays(s.lastCheckIn!, 7)}.</p>
        : <div class="row"><button class="btn primary" onClick={apply}>Apply this change</button><a class="btn" href="#/progress/energy">See the numbers</a></div>)}
    </div>
  );
}

function Planned({ date }: { date: string }) {
  const p = plannedFor(date);
  const d = dayModel(date).d;
  const left = p.filter((x) => !d.entries.some((e) => e.src === "mmc" && e.ref?.startsWith(x.sku)));
  if (!left.length) return null;
  const add = (x: (typeof p)[number]) => {
    addEntries(date, [{ id: rid(), meal: x.meal, name: x.name, brand: MMC_KIND_LABEL[x.kind], src: "mmc", ref: `${x.sku}:${x.kind}`, qty: 1, unit: "serve", n: planEntryVec(x.sku, x.kind) }]);
    say("Added to your diary");
  };
  return (
    <div class="card">
      <h2>From your meal plan</h2>
      <ul class="list">
        {left.map((x) => (
          <li key={x.sku + x.meal}><div class="item">
            <span class="grow"><span class="t">{x.name}</span><br /><span class="s">{x.meal === 1 ? "Lunch" : "Dinner"}, {MMC_KIND_LABEL[x.kind]}, {E(val(planEntryVec(x.sku, x.kind), "kj") / 4.184)} {EU()}</span></span>
            <button class="btn small" onClick={() => add(x)}>Add</button>
          </div></li>
        ))}
      </ul>
    </div>
  );
}

function HabitsCard() {
  const date = today.value;
  const ws = weekStart(new Date(date + "T00:00:00"));
  const h = habits(dayList.value, dailyWeights.value, garminList.value, model.value.t, tset.value.goal, ws, date, tset.value.waterGoal);
  const items: [string, number][] = [["Logged", h.logged], ["Protein", h.protein], ["Fibre", h.fibre], ["Sat fat in range", h.sat], ["Weighed", h.weighed], ["Steps", h.steps]];
  return (
    <a class="card" href="#/progress/habits" style="display:block;text-decoration:none;color:inherit">
      <div class="meal-h"><h2>This week</h2><span class="tiny">{h.streak} day logging streak</span></div>
      <div class="kv">{items.map(([k, n]) => <div key={k}><b class="kpi">{n}/7</b><div class="tiny">{k}</div></div>)}</div>
    </a>
  );
}

function WeightSpark() {
  const t = trend(dailyWeights.value).slice(-90);
  const m = model.value;
  return (
    <div class="card">
      <div class="card-h"><h2>Weight</h2><button class="addc" onClick={() => weighIn(today.value)} aria-label="Add a weight">{Icon.plus}</button></div>
      <div class="sub tiny" style="margin:-6px 0 8px">Last 90 days{m.trendKg != null ? `. Trend ${m.trendKg.toFixed(1)} kg${m.exp.kgWeek != null ? `, ${fmtRate(m.exp.kgWeek)}` : ""}` : ""}</div>
      {t.length >= 3
        ? <a href="#/progress/weight" style="display:block;text-decoration:none;color:inherit"><LineChart pts={t.map((p) => ({ x: p.date, y: p.kg, y2: p.trend }))} label="Weight and trend, last 90 days" unit="kg" dotsLabel="Scale" lineLabel="Trend" h={150} /></a>
        : <p class="muted">Weigh in on 3 days to see your trend.</p>}
    </div>
  );
}

const DISCOVER: [string, string, keyof typeof Icon][] = [
  ["#/discover", "Close today's gaps", "food"],
  ["#/kitchen", "This week's meals", "kitchen"],
  ["#/progress/energy", "Your real burn", "flame"],
  ["#/progress/habits", "Weekly report", "chart"],
];
function DiscoverGrid() {
  return (
    <div class="card">
      <div class="card-h"><h2>Discover</h2><a class="btn ghost small" href="#/discover">See all</a></div>
      <div class="dgrid">{DISCOVER.map(([h, l, ic]) => <a key={h} href={h}><span>{Icon[ic]}</span>{l}</a>)}</div>
    </div>
  );
}

const TILE_OPTIONS = ["sf", "tf", "chol", "fb", "na", "s", "k", "ca", "fe", "caf", "alc", "pf", "mf"];
const TILE_TARGET: Record<string, (t: Targets) => [number, "goal" | "limit"] | null> = {
  sf: (t) => [Math.round(t.satMaxG), "limit"], tf: (t) => [Math.round(t.transMaxG * 10) / 10, "limit"], chol: (t) => [t.cholRef, "limit"],
  fb: (t) => [t.fibre, "goal"], na: (t) => [t.sodium, "limit"],
};
function chooseTiles() {
  const C = () => {
    const sel = tset.value.tiles;
    const toggle = (k: string) => setT((x) => { x.tiles = x.tiles.includes(k) ? x.tiles.filter((y) => y !== k) : [...x.tiles, k].slice(-6); });
    return (
      <div class="stack">
        <p class="muted">Pick up to 6 nutrients to show as tiles on the dashboard.</p>
        <div class="chips" style="flex-wrap:wrap">{TILE_OPTIONS.map((k) => <button key={k} class="chip" aria-pressed={sel.includes(k)} onClick={() => toggle(k)}>{LABEL[k as keyof typeof LABEL]}</button>)}</div>
        <button class="btn primary" onClick={() => (sheet.value = null)}>Done</button>
      </div>
    );
  };
  sheet.value = { title: "Dashboard tiles", body: <C /> };
}

export { dayVec };
