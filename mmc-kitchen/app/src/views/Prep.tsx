import { BY_SKU } from "../data";
import { CAN_DOWNLOAD, toCSV, download } from "../logic/csv";
import { addDays, fmtDay } from "../logic/dates";
import { portions, SESSION_LABEL, sessionSlots, storage } from "../logic/plan";
import type { Session } from "../logic/plan";
import { clock, schedule } from "../logic/timeline";
import { planFor, state, update, week } from "../store";
import { go, route, Tag } from "../ui";
import { WeekBar } from "./Plan";
import { SessionSeg } from "./Shop";

const LANES = ["var(--s1)", "var(--s2)", "#00a888", "#d28e05", "#9887ef"];

export function Prep() {
  const s: Session = route.value[1] === "wed" ? "wed" : "sun";
  const plan = planFor(week.value);
  const m = portions(plan, s);
  const recipes = [...m].map(([sku, n]) => ({ p: BY_SKU[sku], portions: n }));
  const tl = schedule(recipes);
  const settings = state.value.settings;
  const start = s === "sun" ? settings.sunStart : settings.wedStart;
  const lane = (sku: string) => LANES[[...m.keys()].indexOf(sku) % LANES.length];
  const freeze = sessionSlots(s).filter((i) => plan.slots[i] && storage(BY_SKU[plan.slots[i]!], i) === "freeze");
  const setStart = (v: string) => update((st) => { if (s === "sun") st.settings.sunStart = v; else st.settings.wedStart = v; });

  return (
    <div>
      <WeekBar />
      <SessionSeg base="prep" s={s} all={false} />
      {!recipes.length ? (
        <div class="card"><p>Nothing planned for this session yet.</p><button class="btn primary" onClick={() => go("plan")}>Go to the planner</button></div>
      ) : (
        <>
          <div class="card stack">
            <h2>{SESSION_LABEL[s]}, {fmtDay(s === "sun" ? addDays(plan.week, -1) : addDays(plan.week, 2))}</h2>
            <ul class="list">
              {recipes.map(({ p, portions: n }) => (
                <li key={p.sku}><a class="item" href={`#/menu/${p.sku}`}><span class="lane" style={{ background: lane(p.sku) }} /><span class="grow t">{p.name}</span><span class="s">x{n}</span></a></li>
              ))}
            </ul>
            {plan.version === "smart" && recipes.some(({ p }) => p.smart.how.length) && (
              <details>
                <summary style="min-height:44px;display:flex;align-items:center;cursor:pointer"><strong>LDL-smart changes to the steps below</strong></summary>
                {recipes.filter(({ p }) => p.smart.how.length).map(({ p }) => (
                  <p key={p.sku}><span class="lane" style={{ background: lane(p.sku) }} /><strong>{p.name}:</strong> {p.smart.how.join(" ")}</p>
                ))}
              </details>
            )}
            <p><strong>{Math.floor(tl.total / 60)} h {tl.total % 60} min</strong> start to finish, {tl.activeMinutes} min hands-on <Tag c="estimate" /></p>
            <label class="field no-print" style="max-width:180px"><span>Start time</span><input type="time" value={start} onChange={(e) => setStart((e.target as HTMLInputElement).value || start)} /></label>
            <div class="row no-print">
              {CAN_DOWNLOAD && <button class="btn small" onClick={() => window.print()}>Print or PDF</button>}
              <button class="btn small" onClick={() => download(`prep-${plan.week}-${s}.csv`, toCSV([["start", "end", "recipe", "step", "equipment", "hands_on", "text"],
                ...tl.tasks.map((t) => [clock(start, t.start), clock(start, t.end), BY_SKU[t.recipe].name, t.step, t.eq, t.active ? "yes" : "no", t.text])]))}>CSV</button>
            </div>
          </div>
          {freeze.length > 0 && <div class="banner">Freeze {freeze.length} portion{freeze.length > 1 ? "s" : ""} on the day: these meals are eaten after their fridge life. Thaw each in the fridge the night before.</div>}
          <div class="card">
            <ol class="tl">
              {tl.tasks.map((t, k) => (
                <li key={k}>
                  <div class="when">{clock(start, t.start)}<div class="tiny">{t.end - t.start} min</div></div>
                  <div class={t.active ? "" : "passive"}>
                    <div><span class="lane" style={{ background: lane(t.recipe) }} /><span class="tiny">{BY_SKU[t.recipe].name}, step {t.step}</span></div>
                    <div>{t.text}</div>
                    <div class="eq">{t.eq}{t.active ? ", hands-on" : ", runs by itself"}</div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <p class="tiny">Cool cooked food and refrigerate within 2 hours. Times grow with portions for chopping and browning. The pressure cooker, air fryer and Nutribullet run one job at a time. The oven takes two trays.</p>
        </>
      )}
    </div>
  );
}
