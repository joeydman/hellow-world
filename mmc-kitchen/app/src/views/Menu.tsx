import { useState } from "preact/hooks";
import { BY_SKU, DATA, ING, lines, nut } from "../data";
import type { Product, Version } from "../data";
import { fmtQty } from "../logic/shop";
import { state, update } from "../store";
import { claimSheet, Num, route, SRC, Tag, money, r0, r1, go } from "../ui";

const CATS: [string, string][] = [["mains", "Mains"], ["all", "All"], ["MEALS", "Meals"], ["FROZEN", "Frozen"], ["PROTEIN_MEAL_BASE", "Meal bases"],
  ["SOUPS", "Soups"], ["BREKKIE", "Breakfast"], ["SNACKS", "Snacks"], ["DRINKS", "Drinks"]];
const SORTS: [string, string][] = [["name", "Name"], ["protein", "Protein"], ["satfat", "Lowest sat fat"], ["fibre", "Fibre"], ["price", "MMC price"], ["rating", "My rating"]];

export function Menu() {
  const sku = route.value[1];
  return sku ? <Detail key={sku} sku={sku} /> : <Catalogue />;
}

function Catalogue() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("mains");
  const [sort, setSort] = useState("name");
  const v: Version = state.value.settings.version;
  const rat = ratingsMap();
  let list = DATA.products.filter((p) => cat === "all" || (cat === "mains" ? p.main : p.category === cat));
  if (q) list = list.filter((p) => (p.name + " " + p.sku).toLowerCase().includes(q.toLowerCase()));
  const key: Record<string, (p: Product) => number | string> = {
    name: (p) => p.name, protein: (p) => -(nut(p, v).protein_g || 0), satfat: (p) => nut(p, v).sat_fat_g || 0,
    fibre: (p) => -(nut(p, v).fibre_g || 0), price: (p) => p.mmc.price_serve, rating: (p) => -(rat[p.sku] || 0),
  };
  list = [...list].sort((a, b) => { const x = key[sort](a), y = key[sort](b); return x < y ? -1 : x > y ? 1 : 0; });
  return (
    <div>
      <input type="search" placeholder={`Search ${DATA.products.length} products`} value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Search products" />
      <div class="chips" style="margin:8px 0" role="group" aria-label="Category">
        {CATS.map(([k, l]) => <button key={k} class="chip" aria-pressed={cat === k} onClick={() => setCat(k)}>{l}</button>)}
      </div>
      <div class="row" style="margin-bottom:8px">
        <label class="field grow"><span>Sort by</span>
          <select value={sort} onChange={(e) => setSort((e.target as HTMLSelectElement).value)}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label class="field grow"><span>Figures for</span>
          <select value={v} onChange={(e) => update((s) => { s.settings.version = (e.target as HTMLSelectElement).value as Version; })}>
            <option value="smart">LDL-smart</option><option value="clone">MMC copy</option>
          </select>
        </label>
      </div>
      <p class="tiny">{list.length} shown. Figures per serve, home version.</p>
      <ul class="list card" style="padding:0 14px">
        {list.map((p) => {
          const n = nut(p, v);
          return (
            <li key={p.sku}><a class="item" href={`#/menu/${p.sku}`}>
              <span class="grow"><span class="t">{p.name}</span><br />
                <span class="s">{r0(n.protein_g)} g protein, {r1(n.sat_fat_g)} g sat fat, {r1(n.fibre_g)} g fibre. MMC {money(p.mmc.price_serve)}</span>
                {!p.clone.pass && <><br /><span class="tag fail">outside label tolerance</span></>}
                {rat[p.sku] && <> <span class="tag checked">{r1(rat[p.sku])}/5</span></>}
              </span>
            </a></li>
          );
        })}
      </ul>
    </div>
  );
}

function ratingsMap(): Record<string, number> {
  const acc: Record<string, number[]> = {};
  for (const e of state.value.log) if (e.rating) (acc[e.sku] ||= []).push(e.rating);
  return Object.fromEntries(Object.entries(acc).map(([k, a]) => [k, a.reduce((x, y) => x + y, 0) / a.length]));
}

function Detail({ sku }: { sku: string }) {
  const p = BY_SKU[sku];
  const [v, setV] = useState<Version>(state.value.settings.version);
  const [serves, setServes] = useState(1);
  const [tab, setTab] = useState<"ingredients" | "method" | "why" | "label">("ingredients");
  if (!p) return <div class="card"><p>Product not found.</p><button class="btn" onClick={() => go("menu")}>Back to the menu</button></div>;
  const date = p.mmc.checked;
  const n = nut(p, v);
  const L = p.mmc.label;
  const wont = state.value.settings.wontEatSku.includes(sku);
  return (
    <div>
      <button class="btn ghost" onClick={() => history.length > 1 ? history.back() : go("menu")} style="padding-left:0">Back</button>
      <h1>{p.name}</h1>
      <p class="tiny">{p.sku}, {p.serving_g} g serve. {p.clone.pass ? <Tag c="derived" /> : <span class="tag fail">outside label tolerance</span>} {p.clone.pass ? "fitted to the MMC label" : "could not be fitted within tolerance, use with care"}</p>

      <div class="seg" role="group" aria-label="Version" style="margin:8px 0">
        <button aria-pressed={v === "smart"} onClick={() => setV("smart")}>LDL-smart</button>
        <button aria-pressed={v === "clone"} onClick={() => setV("clone")}>MMC copy</button>
      </div>

      <div class="card">
        <div class="kv">
          <Num v={r0(n.protein_g)} unit="g" label="Protein" src={SRC.home(date, v)} />
          <Num v={r1(n.sat_fat_g)} unit="g" label="Sat fat" src={SRC.home(date, v)} />
          <Num v={r1(n.fibre_g)} unit="g" label="Fibre" src={SRC.home(date, v)} />
          <Num v={r0(n.energy_kj)} unit="kJ" label="Energy" src={SRC.home(date, v)} />
          <Num v={r1(n.carbs_g)} unit="g" label="Carbs" src={SRC.home(date, v)} />
          <Num v={r1(n.fat_g)} unit="g" label="Fat" src={SRC.home(date, v)} />
          <Num v={r0(n.sodium_mg)} unit="mg" label="Sodium" src={SRC.sodium(date)} />
          <Num v={money(p.mmc.price_serve)} label="MMC price" src={SRC.mmcPrice(p.mmc.url, date)} />
        </div>
        <p class="tiny" style="margin-top:6px">MMC label: {r0(L.protein_g)} g protein, {r1(L.sat_fat_g)} g sat fat, {r1(L.fibre_g)} g fibre, {r0(L.sodium_mg)} mg sodium <Tag c="checked" /></p>
      </div>

      <div class="chips" role="group" aria-label="Section" style="margin-bottom:8px">
        {([["ingredients", "Ingredients"], ["method", "Method"], ["why", v === "smart" ? "What changed" : "Fit to label"], ["label", "MMC label"]] as const).map(([k, l]) =>
          <button key={k} class="chip" aria-pressed={tab === k} onClick={() => setTab(k)}>{l}</button>)}
      </div>

      {tab === "ingredients" && (
        <div class="card">
          <div class="row between" style="margin-bottom:6px">
            <h3 style="margin:0">For {serves} serve{serves > 1 ? "s" : ""}</h3>
            <div class="row">
              <button class="btn small" onClick={() => setServes(Math.max(1, serves - 1))} aria-label="Fewer serves">Less</button>
              <button class="btn small" onClick={() => setServes(Math.min(12, serves + 1))} aria-label="More serves">More</button>
            </div>
          </div>
          <table class="t">
            <tbody>
              {lines(p, v).map(([id, g]) => {
                const ing = ING[id];
                const cooked = ing?.yield && ["raw", "dry"].includes(ing.state) ? Math.round(g * serves * ing.yield) : null;
                return <tr key={id}><td>{ing?.name || id}{ing?.state && ing.state !== "as_purchased" ? <span class="tiny">, {ing.state}</span> : null}{cooked ? <div class="tiny">about {cooked} g cooked <Tag c="estimate" /></div> : null}</td><td class="n">{fmtQty(id, g * serves)}</td></tr>;
              })}
            </tbody>
          </table>
          <p class="tiny" style="margin-top:6px">Equipment: {p.equipment.join(", ")}. Prep {p.prep_min} min, cook {p.cook_min} min. Keeps {p.fridge_days} days in the fridge{p.freezer_months ? `, ${p.freezer_months} months frozen` : ", do not freeze"}. {p.freeze_note}</p>
        </div>
      )}

      {tab === "method" && (
        <div class="card">
          {v === "smart" && p.smart.how.length > 0 && <div class="banner"><strong>LDL-smart changes:</strong> {p.smart.how.join(" ")}</div>}
          <ol class="method">{p.method.map((s, k) => <li key={k}>{s.t} <span class="tiny">({s.eq}, {s.min} min{s.p ? ", runs by itself" : ""})</span></li>)}</ol>
        </div>
      )}

      {tab === "why" && v === "smart" && (
        <div class="card stack">
          {p.smart.swaps.length === 0 && <p>No changes needed. This one already meets the LDL-smart targets.</p>}
          <ul class="list">
            {p.smart.swaps.map((s, k) => {
              const c = s.claim ? DATA.claims[s.claim] : undefined;
              return (
                <li key={k} style="padding:8px 0">
                  <div>{cap(s.rule)}</div>
                  {c && <button class="btn small ghost" style="padding-left:0" onClick={() => claimSheet(s.claim!)}><span class="tag tier">Tier {c.tier}</span> {c.text}</button>}
                </li>
              );
            })}
          </ul>
          {p.smart.notes.length > 0 && <p class="tiny">{p.smart.notes.join(" ")}</p>}
          <p class="tiny">Targets for this recipe: sat fat {p.smart.targets.sat_fat_g_max} g or less, protein {p.smart.targets.protein_g_min} g or more, fibre {p.smart.targets.fibre_g_min} g or more where possible.</p>
        </div>
      )}

      {tab === "why" && v === "clone" && (
        <div class="card">
          <p class="muted">Ingredient grams were fitted to the MMC label (scale {p.clone.scale}). Limits: protein within 2 g, energy within 8%, fat within 3 g, carbs within 5 g.</p>
          <table class="t"><thead><tr><th>Nutrient</th><th class="n">Label</th><th class="n">Home</th><th class="n">Limit</th><th /></tr></thead>
            <tbody>{Object.entries(p.clone.checks).map(([k, [t, g, lim, ok]]) => <tr key={k}><td>{k.replace(/_/g, " ")}</td><td class="n">{t}</td><td class="n">{g}</td><td class="n">{r1(lim)}</td><td>{ok ? <span class="tag checked">ok</span> : <span class="tag fail">off</span>}</td></tr>)}</tbody>
          </table>
        </div>
      )}

      {tab === "label" && (
        <div class="card stack">
          <p class="tiny">From the MMC product page, checked {date}. <a href={p.mmc.url} target="_blank" rel="noopener noreferrer">Open on mymusclechef.com</a></p>
          <p style="font-size:0.9rem">{p.mmc.ingredients_text}</p>
          <p class="tiny">Price {money(p.mmc.price)} for {p.mmc.serves} serve{p.mmc.serves > 1 ? "s" : ""}. {p.mmc.bulk ? "Eligible for the MMC bulk discount (terms unverified)." : "Not eligible for the bulk discount."}</p>
        </div>
      )}

      <button class="btn" onClick={() => update((s) => { s.settings.wontEatSku = wont ? s.settings.wontEatSku.filter((x) => x !== sku) : [...s.settings.wontEatSku, sku]; })}>
        {wont ? "Allow in the planner again" : "Never plan this meal"}
      </button>
    </div>
  );
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith(".") ? "" : ".");
