import { useEffect, useState } from "preact/hooks";
import { DATA } from "../data";
import { gaps } from "../track/engine";
import { loadFoods, mmcFoods, search, type Food, type FoodsDb } from "../track/foods";
import { dayModel, defaultMeal, E, EU, model, today } from "../track/model";
import { KJ_PER_KCAL, scale, val, type Vec } from "../track/nutrients";
import { claimSheet, sheet, Tag } from "../ui";
import { openFood } from "./AddFood";

/** Everyday foods worth knowing for protein, fibre and LDL. Looked up in AUSNUT by name, so values come from the database. */
const STAPLES = [
  "yoghurt greek style natural reduced fat", "cottage cheese", "milk skim", "tuna canned in brine", "chicken breast lean grilled",
  "egg white", "lentil cooked", "chickpea canned drained", "kidney bean canned", "edamame", "tofu firm", "oats rolled raw",
  "barley pearl cooked", "psyllium", "almond raw", "chia seed", "salmon canned", "prawn cooked", "whey protein powder", "kangaroo",
];

type Idea = { f: Food; v: Vec; serve: string; score: number; why: string };

export function Discover() {
  const [db, setDb] = useState<FoodsDb | null>(null);
  useEffect(() => { loadFoods().then(setDb); }, []);
  const date = today.value;
  const v = dayModel(date).v;
  const t = model.value.t;
  const g = gaps(v, t);
  const needP = g.find((x) => x.key === "p")?.amount ?? 0;
  const needF = g.find((x) => x.key === "fb")?.amount ?? 0;
  const left = Math.max(0, t.kcal - val(v, "kj") / KJ_PER_KCAL);

  const ideas: Idea[] = [];
  if (db) {
    for (const q of STAPLES) {
      const f = search(db, [], q, 1)[0];
      if (!f?.per100) continue;
      const s = f.servings[0] || ["100 g", 100];
      const sv = scale(f.per100, s[1] / 100);
      const kc = val(sv, "kj") / KJ_PER_KCAL || 1;
      const p = val(sv, "p"), fb = val(sv, "fb"), sat = val(sv, "sf");
      const score = (needP ? (p / kc) * 100 * Math.min(1, needP / 20) : 0) + (needF ? (fb / kc) * 300 * Math.min(1, needF / 8) : 0) - sat * 2;
      ideas.push({ f, v: sv, serve: s[0], score, why: `${Math.round(p)} g protein, ${fb.toFixed(1)} g fibre, ${sat.toFixed(1)} g sat fat for ${E(kc)} ${EU()}` });
    }
  }
  for (const f of mmcFoods().filter((x) => x.ref.endsWith("smart"))) {
    const sv = f.perServe!; const kc = val(sv, "kj") / KJ_PER_KCAL || 1;
    const p = val(sv, "p"), fb = val(sv, "fb"), sat = val(sv, "sf");
    if (kc > left + 150) continue;
    ideas.push({ f, v: sv, serve: "1 serve", score: (needP ? (p / kc) * 100 * Math.min(1, needP / 20) : 0) + (needF ? (fb / kc) * 300 * Math.min(1, needF / 8) : 0) - sat * 2, why: `${Math.round(p)} g protein, ${fb.toFixed(1)} g fibre, ${sat.toFixed(1)} g sat fat for ${E(kc)} ${EU()}` });
  }
  ideas.sort((a, b) => b.score - a.score);

  const claims = Object.entries(DATA.claims);
  return (
    <div>
      <div class="card stack">
        <h2>Close today's gaps</h2>
        {g.length ? <p class="muted">{g.map((x) => `${x.label} ${x.amount.toLocaleString("en-AU")} ${x.unit}`).join(". ")}. {E(left)} {EU()} left.</p> : <p class="muted">No gaps today. Nice work.</p>}
        {!db && <p class="muted">Loading foods...</p>}
        <ul class="list">
          {ideas.slice(0, 10).map((i) => (
            <li key={i.f.src + i.f.ref}><button class="item" onClick={() => openFood(i.f, date, defaultMeal())}>
              <span class="grow"><span class="t">{i.f.name}</span><br /><span class="s">{i.f.src === "mmc" ? `${i.f.brand}, ` : ""}{i.serve}: {i.why}</span></span>
            </button></li>
          ))}
        </ul>
        <p class="tiny">Ranked by protein and fibre per calorie for what you still need, minus saturated fat. Values from AUSNUT 2023 and your MMC recipes. <Tag c="derived" /></p>
      </div>

      <div class="card stack">
        <h2>Why the app works the way it does</h2>
        {GUIDES.map(([title, body]) => <button key={title} class="item" onClick={() => (sheet.value = { title, body: <div class="stack">{body.map((p) => <p key={p}>{p}</p>)}</div> })}><span class="grow t">{title}</span></button>)}
      </div>

      <div class="card stack">
        <h2>LDL and food: the evidence</h2>
        <ul class="list">
          {claims.map(([id, c]) => (
            <li key={id}><button class="item" onClick={() => claimSheet(id)}>
              <span class="tag tier">{c.tier}</span><span class="grow">{c.text}</span>
            </button></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

const GUIDES: [string, string[]][] = [
  ["Why your goal changes on its own", [
    "Formulas and watches guess what you burn. Your own intake and weight measure it. For the first four weeks the app starts from Garmin or a formula, then shifts weight onto your data as complete days and weigh-ins build up (energy balance, Hall and Chow 2011).",
    "So if your goal drifts by 100 kcal over a month, that is the app learning, not noise.",
  ]],
  ["Why exercise calories are not added back", [
    "Wrist devices misjudge energy use by 30% or more, and most for weights sessions (O'Driscoll 2020; Germini 2022).",
    "Your goal is already built from what you actually burn, with your normal training included. Adding watch calories on top counts training twice. On an unusually big day you can turn on partial credit in Goals.",
  ]],
  ["Why the scale jumps", [
    "Water, glycogen, salt and gut content move body weight 1 to 2 kg from one day to the next. A salty takeaway or a big training day can add 1 kg overnight that is gone two days later.",
    "The trend line (10% a day moving average) filters this out. Make decisions on the trend and on 2 to 3 week rates only.",
  ]],
  ["Recomposition: what to expect", [
    "With heavy lifting, high protein and a small deficit, fat can fall while muscle rises, so weight may barely move. Waist measurement, gym numbers and photos tell you more than the scale.",
    "Protein around 1.6 g per kg a day captures most of the benefit (Morton 2018). Losing faster than about 1% a week costs more muscle (Helms 2014).",
    "A large protein meal is not wasted. After training, 100 g gave a longer muscle-building response than 25 g (Trommelen 2023), so hitting the daily total matters more than splitting it evenly.",
  ]],
  ["Foods that lower LDL", [
    "Saturated fat is the biggest lever. Keeping it under 7% of energy is the heart healthy preset (ESC/EAS 2019, unchanged in the 2025 update).",
    "Each of these adds a little on top: soy protein about 25 g a day (3 to 4%, Blanco Mejia 2019), psyllium about 10 g a day (about 0.3 mmol/L, Jovanovski 2018), oats and barley 3 g beta-glucan a day, legumes most days, and plant sterol enriched foods 2 g a day (8 to 10%, Gylling 2014).",
    "These are food, not supplements. The 2025 ESC/EAS update advises against supplements without proven safety and LDL effect. Your GP should see your next lipid result before and after any change.",
  ]],
  ["Logging accurately", [
    "Weigh food in grams when you can. Cups and spoons are rough. Log oil and sauces: a tablespoon of oil is about 120 kcal.",
    "Scan barcodes for packaged foods. When the online entry and the label disagree, trust the label, and use Create food to save it.",
    "Mark a day as left out if you know you missed things. It keeps the burn estimate honest.",
  ]],
];
