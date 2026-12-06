import { setT, tset } from "../track/db";
import { MACRO_PRESETS, PRESETS, targets, type MacroPreset, type Preset } from "../track/engine";
import { E, EU, model } from "../track/model";
import { go, Tag } from "../ui";

export function Goals() {
  const s = tset.value;
  const m = model.value;
  const p = s.profile, g = s.goal;
  const t = targets(g, m.exp.kcal + m.offset, m.kg, p.sex);
  const num = (fn: (x: number) => void) => (e: Event) => { const v = parseFloat((e.target as HTMLInputElement).value); if (Number.isFinite(v)) setT(() => fn(v)); };
  return (
    <div>
      <div class="card stack">
        <h2>You</h2>
        <div class="grid2">
          <label class="field"><span>Height (cm)</span><input type="number" inputMode="numeric" value={p.heightCm ?? ""} placeholder="Needed for the formula" onChange={num((v) => setT((x) => { x.profile.heightCm = v; }))} /></label>
          <label class="field"><span>Age</span><input type="number" inputMode="numeric" value={p.age} onChange={num((v) => setT((x) => { x.profile.age = v; }))} /></label>
        </div>
        <div class="seg" role="group" aria-label="Sex for the formula"><button aria-pressed={p.sex === "m"} onClick={() => setT((x) => { x.profile.sex = "m"; })}>Male</button><button aria-pressed={p.sex === "f"} onClick={() => setT((x) => { x.profile.sex = "f"; })}>Female</button></div>
        <label class="field"><span>Activity outside logged exercise, for the starting estimate</span>
          <select value={p.activity} onChange={(e) => setT((x) => { x.profile.activity = +(e.target as HTMLSelectElement).value; })}>
            <option value={1.4}>Desk job, little walking (1.4)</option>
            <option value={1.55}>Desk job plus 3 to 5 workouts a week (1.55)</option>
            <option value={1.7}>On your feet or training most days (1.7)</option>
            <option value={1.85}>Very active (1.85)</option>
          </select>
        </label>
        <p class="tiny">Only used until Garmin data or four weeks of your own logging take over.</p>
      </div>

      <div class="card stack">
        <h2>Goal</h2>
        <ul class="list">
          {(Object.keys(PRESETS) as Preset[]).map((k) => (
            <li key={k}><button class="item" aria-pressed={g.preset === k} onClick={() => setT((x) => { x.goal.preset = k; x.goal.offset = 0; })} style={g.preset === k ? "background:var(--accent-soft)" : ""}>
              <span class="grow"><span class="t">{PRESETS[k].label}{g.preset === k ? ", selected" : ""}</span><br /><span class="s">{PRESETS[k].note} About {(Math.abs(PRESETS[k].pct) / 100 * m.kg).toFixed(2)} kg a week for you.</span></span>
            </button></li>
          ))}
        </ul>
        <p class="tiny">For a recomposition with LDL to bring down, a slow loss or recomposition keeps training quality and lets diet quality, not just quantity, do the work.</p>
      </div>

      <div class="card stack">
        <h2>How you eat</h2>
        <div class="chips">{(Object.keys(MACRO_PRESETS) as MacroPreset[]).map((k) => <button key={k} class="chip" aria-pressed={g.macro === k} onClick={() => setT((x) => { x.goal.macro = k; })}>{MACRO_PRESETS[k].label}</button>)}</div>
        <p class="muted">{MACRO_PRESETS[g.macro].note}</p>
        <div class="grid2">
          <label class="field"><span>Protein (g a day)</span><input type="number" inputMode="numeric" value={g.proteinG} onChange={num((v) => setT((x) => { x.goal.proteinG = v; }))} /></label>
          <label class="field"><span>Step goal</span><input type="number" inputMode="numeric" step="500" value={g.stepGoal} onChange={num((v) => setT((x) => { x.goal.stepGoal = v; }))} /></label>
          <label class="field"><span>Water (mL a day)</span><input type="number" inputMode="numeric" step="250" value={s.waterGoal} onChange={num((v) => setT((x) => { x.waterGoal = v; }))} /></label>
        </div>
        <p class="tiny">Protein {(g.proteinG / m.kg).toFixed(1)} g per kg. About 1.6 g per kg a day gets most of the muscle benefit, with little gain above 2.2 g (Morton 2018, BJSM). <Tag c="checked" /></p>
        <label class="field"><span>Add exercise calories back to your goal</span>
          <select value={g.exerciseCredit} onChange={(e) => setT((x) => { x.goal.exerciseCredit = +(e.target as HTMLSelectElement).value as 0 | 0.5 | 1; })}>
            <option value={0}>No (recommended)</option><option value={0.5}>Half of above-usual activity</option><option value={1}>All above-usual activity</option>
          </select>
        </label>
        <p class="tiny">Your goal already comes from what you burn, training included. Adding watch calories on top counts them twice, and the watch figure itself can be 30% or more out.</p>
        <div class="seg" role="group" aria-label="Energy unit"><button aria-pressed={s.unit === "kcal"} onClick={() => setT((x) => { x.unit = "kcal"; })}>Show kcal</button><button aria-pressed={s.unit === "kJ"} onClick={() => setT((x) => { x.unit = "kJ"; })}>Show kJ</button></div>
      </div>

      <div class="card stack">
        <h2>Your daily targets</h2>
        <div class="kv">
          <div><b class="kpi">{E(t.kcal)}</b><div class="tiny">{EU()}</div></div>
          <div><b class="kpi">{t.p} g</b><div class="tiny">Protein</div></div>
          <div><b class="kpi">{t.c} g</b><div class="tiny">Carbohydrate</div></div>
          <div><b class="kpi">{t.f} g</b><div class="tiny">Fat</div></div>
          <div><b class="kpi">{t.satMaxG} g</b><div class="tiny">Sat plus trans fat, max</div></div>
          <div><b class="kpi">{t.fibre} g</b><div class="tiny">Fibre, min</div></div>
          <div><b class="kpi">{t.sodium.toLocaleString("en-AU")} mg</b><div class="tiny">Sodium, max</div></div>
          <div><b class="kpi">{s.goal.stepGoal.toLocaleString("en-AU")}</b><div class="tiny">Steps</div></div>
        </div>
        {t.floorApplied && <p class="banner">The goal hit the 1,500 kcal floor. Going lower without medical supervision risks muscle loss and missing nutrients. Choose a slower rate.</p>}
        <p class="tiny">Burn estimate {E(m.exp.kcal)} {EU()} ({Math.round(m.exp.confidence * 100)}% from your own data). Targets update as the estimate learns. <Tag c="estimate" /></p>
        <button class="btn primary" onClick={() => { setT((x) => { x.setupDone = true; }); go("today"); }}>Done</button>
      </div>
    </div>
  );
}
