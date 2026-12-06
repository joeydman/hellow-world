import { signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { DATA } from "./data";
import type { Claim } from "./data";
import { fmtLong } from "./logic/dates";
import { setDownloadFallback } from "./logic/csv";

// ---------- routing (hash based, works inside an artifact and offline) ----------
export const route = signal<string[]>(parseHash());
function parseHash(): string[] {
  const h = (typeof location !== "undefined" ? location.hash : "").replace(/^#\/?/, "");
  return h ? h.split("/").map(decodeURIComponent) : ["today"];
}
if (typeof window !== "undefined") window.addEventListener("hashchange", () => { route.value = parseHash(); window.scrollTo(0, 0); });
export const go = (...parts: string[]) => { location.hash = "#/" + parts.map(encodeURIComponent).join("/"); };

// ---------- bottom sheet for sources and pickers ----------
export const sheet = signal<{ title: string; body: ComponentChildren } | null>(null);
export function Sheet() {
  const s = sheet.value;
  if (!s) return null;
  return (
    <div class="sheet-bg" onClick={(e) => { if (e.target === e.currentTarget) sheet.value = null; }}>
      <div class="sheet" role="dialog" aria-modal="true" aria-label={s.title}>
        <button class="btn ghost close" onClick={() => (sheet.value = null)} aria-label="Close">Close</button>
        <h2>{s.title}</h2>
        {s.body}
      </div>
    </div>
  );
}

// ---------- confidence and sources ----------
export type Conf = "checked" | "derived" | "estimate";
const CONF_TEXT: Record<Conf, string> = {
  checked: "Read directly from the source on the date shown.",
  derived: "Calculated from checked data. The method is shown.",
  estimate: "A modelled figure with known error. Use as a guide only.",
};
export function Tag({ c }: { c: Conf }) {
  return <span class={`tag ${c}`}>{c}</span>;
}
export type Source = { what: string; source: string; date?: string; conf: Conf; url?: string; method?: string };
export function showSource(title: string, s: Source) {
  sheet.value = {
    title,
    body: (
      <div class="stack">
        <p><Tag c={s.conf} /> <span class="muted">{CONF_TEXT[s.conf]}</span></p>
        <p><strong>What:</strong> {s.what}</p>
        <p><strong>Source:</strong> {s.source}{s.date ? `, checked ${fmtLong(s.date)}` : ""}</p>
        {s.method && <p><strong>How:</strong> {s.method}</p>}
        {s.url && <p><a href={s.url} target="_blank" rel="noopener noreferrer">Open the source</a></p>}
      </div>
    ),
  };
}
export function Num({ v, label, unit = "", src }: { v: string | number | null; label: string; unit?: string; src: Source }) {
  return (
    <button class="num-btn" onClick={() => showSource(label, src)} aria-label={`${label}: ${v ?? "unknown"} ${unit}. Show source`}>
      <span class="v">{v ?? "?"}{unit && <small> {unit}</small>}</span>
      <span class="l">{label} <Tag c={src.conf} /></span>
    </button>
  );
}

export const SRC = {
  mmcLabel: (sku: string, url: string, date: string): Source => ({
    what: `MMC nutrition panel, per serve (${sku})`, source: "mymusclechef.com product page", date, conf: "checked", url,
  }),
  mmcPrice: (url: string, date: string): Source => ({
    what: "MMC single price, no offers applied", source: "mymusclechef.com menu", date, conf: "checked", url,
  }),
  home: (date: string, version: "smart" | "clone"): Source => ({
    what: version === "smart" ? "Nutrition of the LDL-smart home version, per serve" : "Nutrition of the home version of the MMC meal, per serve",
    source: `${DATA.meta.afcd}, applied to the recipe grams`, date, conf: "derived",
    method: version === "smart"
      ? "Start from the home version, apply the LDL swaps listed, then add up AFCD values for each ingredient."
      : "Ingredient grams fitted to the MMC label by constrained least squares (each ingredient within 30% of its label-derived start), then AFCD values added up.",
  }),
  sodium: (date: string): Source => ({
    what: "Sodium of a home version", source: `${DATA.meta.afcd}`, date, conf: "estimate",
    method: "Sodium is not fitted to the label. Salt, stock and sauces vary by brand, so this can be 25% or more off.",
  }),
};

export function claimSheet(id: string) {
  const c: Claim | undefined = DATA.claims[id];
  if (!c) return;
  sheet.value = {
    title: `Evidence tier ${c.tier}`,
    body: (
      <div class="stack">
        <p>{c.text}</p>
        <p class="muted">Tier A: randomised trials or meta-analysis. Tier B: observational studies plus mechanism. Tier C: mechanism or expert opinion.</p>
        <p class="tiny">{c.source}</p>
        {c.url && <p><a href={c.url} target="_blank" rel="noopener noreferrer">Check the source</a></p>}
      </div>
    ),
  };
}

// ---------- nutrient comparison bars (MMC vs home) ----------
export type BarRow = { name: string; unit: string; a: number; b: number; target?: number; targetLabel?: string; dp?: number };
export function Bars({ rows, aLabel, bLabel }: { rows: BarRow[]; aLabel: string; bLabel: string }) {
  return (
    <div>
      <div class="legend" aria-hidden="true"><span><i style="background:var(--s1)" />{aLabel}</span><span><i style="background:var(--s2)" />{bLabel}</span></div>
      <div class="bars" style="margin-top:8px">
        {rows.map((r) => {
          const max = Math.max(r.a, r.b, r.target || 0) * 1.08 || 1;
          const f = (x: number) => x.toFixed(r.dp ?? 0);
          return (
            <div class="bar-row" key={r.name}>
              <div class="name"><span>{r.name}</span>{r.target !== undefined && <span class="tiny">{r.targetLabel}</span>}</div>
              {[["s1", r.a, aLabel], ["s2", r.b, bLabel]].map(([cls, v, lab]) => (
                <div class="bar" key={cls as string} title={`${lab}: ${f(v as number)} ${r.unit}`}>
                  <div class="track">
                    <div class={`fill ${cls}`} style={{ width: `${((v as number) / max) * 100}%` }} />
                    {r.target !== undefined && <div class="target" style={{ left: `${(r.target / max) * 100}%` }} />}
                  </div>
                  <span class="val">{f(v as number)} {r.unit}</span>
                </div>
              ))}
            </div>
          );
        })}
      </div>
      <details style="margin-top:8px"><summary class="tiny" style="min-height:44px;display:flex;align-items:center;cursor:pointer">Show as a table</summary>
        <table class="t"><thead><tr><th>Nutrient</th><th class="n">{aLabel}</th><th class="n">{bLabel}</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name} ({r.unit})</td><td class="n">{r.a.toFixed(r.dp ?? 0)}</td><td class="n">{r.b.toFixed(r.dp ?? 0)}</td></tr>)}</tbody>
        </table>
      </details>
    </div>
  );
}

export function GpFooter() {
  return (
    <footer class="gp">
      <p>{DATA.meta.footer}</p>
      <p class="tiny">This app never suggests red yeast rice, berberine, niacin or a ketogenic diet. Nutrition from {DATA.meta.afcd}. MMC data checked {fmtLong(DATA.meta.mmc_checked)}.</p>
    </footer>
  );
}

// ---------- icons (inline, no network) ----------
const P = (d: string) => <path d={d} fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />;
const Fl = (d: string) => <path d={d} fill="currentColor" fill-rule="evenodd" />;
export const Icon = {
  home: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z")}</svg>,
  plan: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2zM5 9v11h14V9zM7 11h3v3H7zM11 11h3v3h-3zM15 11h3v3h-3z")}</svg>,
  shop: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M5 7h14l-1.5 12h-11zM9 7a3 3 0 0 1 6 0")}</svg>,
  prep: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z")}</svg>,
  menu: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M4 6h16M4 12h16M4 18h10")}</svg>,
  more: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M5 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM12 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM19 10a2 2 0 1 1 0 4 2 2 0 0 1 0-4z")}</svg>,
  today: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z")}</svg>,
  diary: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 7v1.8h8V7zM8 11v1.8h8V11zM8 15v1.8h5V15z")}</svg>,
  plus: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M12 5v14M5 12h14")}</svg>,
  progress: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M4 19h16M6 15l4-5 3 3 5-7")}</svg>,
  flag: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M5 21V4M5 4h11l-2 4 2 4H5")}</svg>,
  food: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 0-3 3-3 6s1 4 3 4v8")}</svg>,
  flame: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M12 22c-4.4 0-7-3-7-6.6 0-4.4 4.2-6.4 4.4-11.4 3.3 2 4.6 4.6 4.6 6.8 1-.8 1.8-2 2-3.2 2.2 2.2 3 4.6 3 7.8 0 3.6-2.6 6.6-7 6.6z")}</svg>,
  weight: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M5 8h14l-1.5 12h-11zM12 8V5M9 13l3-2")}</svg>,
  steps: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M8 3c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM6 15h4v2a2 2 0 0 1-4 0zM16 7c2 0 3 2 3 5s-1 5-3 5-3-2-3-5 1-5 3-5zM14 19h4v1a2 2 0 0 1-4 0z")}</svg>,
  bell: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0")}</svg>,
  gear: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-1V4h-4v3l-2 1-2-1-2 4 2 1v0l-2 1 2 4 2-1 2 1v3h4v-3l2-1 2 1 2-4z")}</svg>,
  link: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1")}</svg>,
  book: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2zM4 5v16")}</svg>,
  bolt: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M13.5 2L4 14h6.5L9.5 22 20 9.5h-6.6z")}</svg>,
  chart: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M5 20V10M12 20V4M19 20v-7")}</svg>,
  upload: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M12 16V4M7 9l5-5 5 5M5 20h14")}</svg>,
  bellf: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M12 2a6 6 0 0 0-6 6v5l-2 3v1h16v-1l-2-3V8a6 6 0 0 0-6-6zM9.5 19h5a2.5 2.5 0 0 1-5 0z")}</svg>,
  search: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20")}</svg>,
  barcode: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M3 5h2v14H3zM6.5 5h1v14h-1zM9 5h2v14H9zM12.5 5h1v14h-1zM15 5h1.5v14H15zM18 5h1v14h-1zM20.5 5H22v14h-1.5z")}</svg>,
  pie: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M11 3.05A9 9 0 1 0 20.95 13H11zM13 2.05V11h8.95A9 9 0 0 0 13 2.05z")}</svg>,
  scale: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M6 3h12a3 3 0 0 1 3 3v12a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3zM12 6a5 5 0 0 0-5 5h2.2l2.3-3 .9.6-1.7 2.4H17a5 5 0 0 0-5-5z")}</svg>,
  run: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M14 2.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4zM10 8l4-.5 2.5 3.5H20v2h-4.5L14 11l-1 3.5 3 3V22h-2v-3.5l-3.2-2.7L9.5 21H7.4l2.4-7.5-1.3.5L7 17H5l2-5 3-1.5.5-1.5-1.5.7L7.5 12 6 11z")}</svg>,
  drop: <svg viewBox="0 0 24 24" aria-hidden="true">{Fl("M12 2.5c3 4 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 3-7 6-11z")}</svg>,
  kitchen: <svg viewBox="0 0 24 24" aria-hidden="true">{P("M4 10h16v3a6 6 0 0 1-6 6h-4a6 6 0 0 1-6-6zM8 7c0-1 1-1 1-2M12 7c0-1 1-1 1-2M16 7c0-1 1-1 1-2")}</svg>,
};

export const r0 = (x: number | null | undefined) => (x === null || x === undefined ? "?" : Math.round(x).toString());
export const r1 = (x: number | null | undefined) => (x === null || x === undefined ? "?" : (Math.round(x * 10) / 10).toString());
export const money = (x: number) => `$${x.toFixed(2)}`;

// Inside the artifact, exports open as text with a Copy button instead of a download.
setDownloadFallback((name, text) => {
  sheet.value = {
    title: name,
    body: (
      <div class="stack">
        <p class="muted">Downloads are blocked here. Copy the text and paste it into Notes, a spreadsheet or a file named {name}. The installable app saves files directly.</p>
        <textarea readOnly rows={10} style="font-family:ui-monospace,monospace;font-size:13px" value={text} aria-label="Export text" />
        <CopyButton text={text} />
      </div>
    ),
  };
});
function CopyButton({ text }: { text: string }) {
  return <button class="btn primary" onClick={async (e) => {
    const b = e.currentTarget as HTMLButtonElement;
    try { await navigator.clipboard.writeText(text); b.textContent = "Copied"; } catch { b.textContent = "Select the text and copy it"; }
  }}>Copy</button>;
}
