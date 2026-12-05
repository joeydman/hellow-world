import { BY_SKU, DATA } from "../data";
import { addDays, fmtDay, weekStart } from "../logic/dates";
import { mmcCost, portions, SESSION_LABEL, weekNut } from "../logic/plan";
import type { Session } from "../logic/plan";
import { schedule } from "../logic/timeline";
import { fillWeek, planFor, state, week } from "../store";
import { Bars, go, Num, SRC, Tag, money, r0 } from "../ui";

export function Home() {
  const w = week.value;
  const plan = planFor(w);
  const s = state.value.settings;
  const filled = plan.slots.filter(Boolean).length;
  const date = DATA.meta.mmc_checked;

  if (!filled) {
    return (
      <div>
        <div class="card stack">
          <h2>No plan for the week of {fmtDay(w)}</h2>
          <p class="muted">Pick 14 meals, cooked in two sessions: Sunday for Monday to Wednesday, Wednesday evening for Thursday to Sunday.</p>
          <div class="row">
            <button class="btn primary" onClick={() => fillWeek(w)}>Fill the week for me</button>
            <button class="btn" onClick={() => go("plan")}>Plan it myself</button>
          </div>
        </div>
        <About />
      </div>
    );
  }

  const v = plan.version;
  const mmc = weekNut(plan, BY_SKU, "mmc");
  const home = weekNut(plan, BY_SKU, v);
  const n = mmc.meals || 1;
  const per = (x: number | null) => (x || 0) / n;
  const homeLabel = v === "smart" ? "LDL-smart at home" : "MMC copy at home";
  const protDay = (home.total.protein_g || 0) / 7;
  const cost = mmcCost(plan, BY_SKU);

  return (
    <div>
      <div class="card stack">
        <h2>Verdict for {filled} meals</h2>
        <p class="muted">Average per meal, MMC as sold against your home version. The line marks your target.</p>
        <Bars aLabel="MMC" bLabel={homeLabel} rows={[
          { name: "Saturated fat", unit: "g", a: per(mmc.total.sat_fat_g), b: per(home.total.sat_fat_g), target: 5, targetLabel: "target 5 g or less", dp: 1 },
          { name: "Protein", unit: "g", a: per(mmc.total.protein_g), b: per(home.total.protein_g), target: 40, targetLabel: "target 40 g or more" },
          { name: "Fibre", unit: "g", a: per(mmc.total.fibre_g), b: per(home.total.fibre_g), target: 8, targetLabel: "target 8 g or more", dp: 1 },
          { name: "Sodium", unit: "mg", a: per(mmc.total.sodium_mg), b: per(home.total.sodium_mg), targetLabel: "home figure is an estimate" },
        ]} />
        <p class="tiny">MMC figures: labels <Tag c="checked" />. Home figures: AFCD <Tag c="derived" />, sodium <Tag c="estimate" />.</p>
      </div>

      <div class="card stack">
        <h2>Protein</h2>
        <div class="row">
          <Num v={r0(protDay)} unit="g a day" label="From planned meals" src={SRC.home(date, v)} />
          <span class="grow" />
        </div>
        <p>Your target is {s.proteinTarget} g a day. {protDay >= s.proteinTarget
          ? "The planned meals cover it."
          : `Breakfast and snacks need to supply about ${r0(s.proteinTarget - protDay)} g, for example 200 g high-protein yoghurt (about 20 g) and a whey shake (about 25 g).`}</p>
      </div>

      <div class="card stack">
        <h2>Cost</h2>
        <div class="row">
          <Num v={money(cost)} label={`These ${filled} meals from MMC`} src={SRC.mmcPrice("https://www.mymusclechef.com/menu", date)} />
        </div>
        <p class="muted">Listed single prices, no offers applied. Home cost waits for supermarket prices, which are not loaded yet.</p>
      </div>

      <NextSession />
      <About />
    </div>
  );
}

function NextSession() {
  const plan = planFor(week.value);
  const today = new Date();
  const dow = (today.getDay() + 6) % 7; // Monday 0
  // A future week starts with its Sunday cook. In the current week, Monday to Wednesday look ahead to Wednesday.
  const s: Session = plan.week > weekStart(today) ? "sun" : dow <= 2 ? "wed" : "sun";
  const m = portions(plan, s);
  if (!m.size) return null;
  const tl = schedule([...m].map(([sku, n]) => ({ p: BY_SKU[sku], portions: n })));
  const day = s === "sun" ? addDays(plan.week, -1) : addDays(plan.week, 2);
  return (
    <div class="card stack">
      <h2>{SESSION_LABEL[s]}, {fmtDay(day)}</h2>
      <ul class="list">
        {[...m].map(([sku, k]) => <li key={sku}><a class="item" href={`#/menu/${sku}`}><span class="grow t">{BY_SKU[sku].name}</span><span class="s">{k} portions</span></a></li>)}
      </ul>
      <p>About {Math.floor(tl.total / 60)} h {tl.total % 60} min, {tl.activeMinutes} min hands-on <Tag c="estimate" /></p>
      <div class="row">
        <button class="btn primary" onClick={() => go("shop", s)}>Shopping list</button>
        <button class="btn" onClick={() => go("prep", s)}>Prep timeline</button>
      </div>
    </div>
  );
}

function About() {
  return (
    <div class="card flat stack">
      <h3>How this works</h3>
      <p class="muted">Every MMC meal ({DATA.products.length} products) has a home recipe fitted to its nutrition label, plus an LDL-smart version that cuts saturated fat, adds fibre and keeps protein at 40 g or more for mains. Tap any number to see where it comes from.</p>
      <p class="tiny">Sunday cook covers Monday to Wednesday. Wednesday cook covers Thursday to Sunday.</p>
    </div>
  );
}
