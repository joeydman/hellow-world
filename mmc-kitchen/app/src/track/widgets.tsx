/** Small chart and meter components for the tracker. Inline SVG, no libraries. */
import { useState } from "preact/hooks";
import { toast } from "./model";

export function Ring({ frac, over, stroke, children }: { frac: number; over?: boolean; stroke?: string; children?: preact.ComponentChildren }) {
  const r = 56, c = 2 * Math.PI * r;
  const f = Math.max(0, Math.min(1, frac));
  return (
    <div class="ring">
      <svg viewBox="0 0 132 132" aria-hidden="true">
        <circle cx="66" cy="66" r={r} fill="none" stroke="var(--surface-2)" stroke-width="12" />
        <circle cx="66" cy="66" r={r} fill="none" stroke={over ? "var(--over)" : stroke || "var(--accent)"} stroke-width="12" stroke-linecap="round"
          stroke-dasharray={`${c * f} ${c}`} />
      </svg>
      <div class="mid">{children}</div>
    </div>
  );
}

/** Progress toward a target. `limit` meters turn red past the target; `goal` meters are good at or above it. */
export function Meter({ name, v, target, unit, kind = "goal", fill, dp = 0, note }: {
  name: string; v: number | null; target: number; unit: string; kind?: "goal" | "limit" | "ref"; fill?: string; dp?: number; note?: string;
}) {
  const val = v ?? 0;
  const max = Math.max(target * 1.25, val) || 1;
  const over = kind === "limit" && val > target;
  const f = (x: number) => x.toLocaleString("en-AU", { maximumFractionDigits: dp, minimumFractionDigits: dp });
  const left = kind === "limit" ? `${f(Math.max(0, target - val))} ${unit} left` : kind === "goal" ? (val >= target ? "Done" : `${f(target - val)} ${unit} to go`) : "";
  return (
    <div class="meter">
      <span class="nm">{name}{note && <span class="tiny"> {note}</span>}</span>
      <span class="vl">{v == null ? "no data" : `${f(val)} / ${f(target)} ${unit}`}</span>
      <div class="tr" role="img" aria-label={`${name}: ${v == null ? "no data" : f(val)} of ${f(target)} ${unit}`}>
        <div class={`fl${over ? " over" : ""}`} style={{ width: `${(val / max) * 100}%`, background: !over && fill ? fill : undefined }} />
        <div class="mk" style={{ left: `${(target / max) * 100}%` }} />
      </div>
      {left && <span class={`tiny${over ? " bad" : ""}`} style="grid-column:1/-1">{over ? `${f(val - target)} ${unit} over` : left}</span>}
    </div>
  );
}

export type Pt = { x: string; y: number | null; y2?: number | null };

/**
 * Line chart over dates: optional raw dots (y) and a line (y2). One y axis. Tap or drag to read values.
 */
export function LineChart({ pts, label, unit, dotsLabel, lineLabel, target, dp = 1, h = 180 }: {
  pts: Pt[]; label: string; unit: string; dotsLabel?: string; lineLabel?: string; target?: number | null; dp?: number; h?: number;
}) {
  const [hi, setHi] = useState<number | null>(null);
  const W = 340, H = h, L = 36, R = 8, T = 10, B = 22;
  const ys = pts.flatMap((p) => [p.y, p.y2]).filter((v): v is number => v != null).concat(target != null ? [target] : []);
  if (!pts.length || !ys.length) return <p class="muted">No data yet.</p>;
  let lo = Math.min(...ys), hiY = Math.max(...ys);
  if (hiY - lo < 1) { lo -= 0.5; hiY += 0.5; }
  const pad = (hiY - lo) * 0.08; lo -= pad; hiY += pad;
  const x = (i: number) => L + (pts.length === 1 ? (W - L - R) / 2 : (i / (pts.length - 1)) * (W - L - R));
  const y = (v: number) => T + (1 - (v - lo) / (hiY - lo)) * (H - T - B);
  const ticks = [lo + pad, (lo + hiY) / 2, hiY - pad];
  const line = pts.map((p, i) => (p.y2 == null ? null : `${x(i)},${y(p.y2)}`)).filter(Boolean).join(" ");
  const pick = (e: PointerEvent) => {
    const svg = e.currentTarget as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    const i = Math.round(((px - L) / (W - L - R)) * (pts.length - 1));
    setHi(Math.max(0, Math.min(pts.length - 1, i)));
  };
  const cur = hi != null ? pts[hi] : pts[pts.length - 1];
  const f = (v: number | null | undefined) => (v == null ? "no entry" : `${v.toFixed(dp)} ${unit}`);
  return (
    <figure style="margin:0">
      {dotsLabel && <div class="legend" style="margin-bottom:4px">
        {dotsLabel && <span><i style="background:var(--ink-3);border-radius:50%" />{dotsLabel}</span>}
        {lineLabel && <span><i style="background:var(--s1);height:3px;vertical-align:3px" />{lineLabel}</span>}
        {target != null && <span><i style="background:var(--ink);width:12px;height:2px;vertical-align:3px" />Target</span>}
      </div>}
      <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} onPointerDown={pick} onPointerMove={(e) => e.buttons && pick(e)}>
        {ticks.map((t) => (<g key={t}><line class="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 4} y={y(t) + 4} text-anchor="end">{t.toFixed(dp > 0 && hiY - lo < 10 ? 1 : 0)}</text></g>))}
        <text x={L} y={H - 4}>{short(pts[0].x)}</text>
        <text x={W - R} y={H - 4} text-anchor="end">{short(pts[pts.length - 1].x)}</text>
        {target != null && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3" />}
        {pts.map((p, i) => p.y != null && <circle key={i} cx={x(i)} cy={y(p.y)} r="2.5" fill="var(--ink-3)" />)}
        {line && <polyline points={line} fill="none" stroke="var(--s1)" stroke-width="2" stroke-linejoin="round" />}
        {hi != null && <line x1={x(hi)} x2={x(hi)} y1={T} y2={H - B} stroke="var(--ink-2)" stroke-width="1" />}
        {hi != null && cur.y2 != null && <circle cx={x(hi)} cy={y(cur.y2)} r="4" fill="var(--s1)" stroke="var(--surface)" stroke-width="2" />}
      </svg>
      <figcaption class="tip">{short(cur.x)}: {dotsLabel ? `${dotsLabel} ${f(cur.y)}` : ""}{lineLabel ? `${dotsLabel ? ", " : ""}${lineLabel} ${f(cur.y2)}` : ""}</figcaption>
    </figure>
  );
}

/** Bars over dates with an optional target line. */
export function BarChart({ pts, label, unit, target, h = 150 }: { pts: Pt[]; label: string; unit: string; target?: number | null; h?: number }) {
  const [hi, setHi] = useState<number | null>(null);
  const W = 340, H = h, L = 40, R = 8, T = 10, B = 22;
  const vals = pts.map((p) => p.y ?? 0);
  const max = Math.max(...vals, target ?? 0) * 1.1 || 1;
  const bw = (W - L - R) / Math.max(1, pts.length);
  const y = (v: number) => T + (1 - v / max) * (H - T - B);
  const cur = hi != null ? pts[hi] : pts[pts.length - 1];
  if (!pts.length) return <p class="muted">No data yet.</p>;
  return (
    <figure style="margin:0">
      <svg class="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {[0, max / 2 / 1.1, max / 1.1].map((t) => (<g key={t}><line class="grid" x1={L} x2={W - R} y1={y(t)} y2={y(t)} /><text x={L - 4} y={y(t) + 4} text-anchor="end">{Math.round(t).toLocaleString("en-AU")}</text></g>))}
        {pts.map((p, i) => p.y != null && p.y > 0 && (
          <rect key={i} x={L + i * bw + 1} y={y(p.y)} width={Math.max(1, bw - 2)} height={H - B - y(p.y)} rx="2"
            fill={hi === i ? "var(--accent)" : "var(--s1)"} onPointerDown={() => setHi(i)} onPointerEnter={() => setHi(i)} />
        ))}
        {pts.map((_, i) => <rect key={`h${i}`} x={L + i * bw} y={T} width={bw} height={H - T - B} fill="transparent" onPointerDown={() => setHi(i)} onPointerEnter={() => setHi(i)} />)}
        {target != null && <line x1={L} x2={W - R} y1={y(target)} y2={y(target)} stroke="var(--ink)" stroke-width="1.5" stroke-dasharray="4 3" />}
        <text x={L} y={H - 4}>{short(pts[0].x)}</text>
        <text x={W - R} y={H - 4} text-anchor="end">{short(pts[pts.length - 1].x)}</text>
      </svg>
      <figcaption class="tip">{short(cur.x)}: {cur.y == null ? "no data" : `${Math.round(cur.y).toLocaleString("en-AU")} ${unit}`}{target != null ? `, target ${Math.round(target).toLocaleString("en-AU")}` : ""}</figcaption>
    </figure>
  );
}

const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const short = (d: string) => { const [, m, dd] = d.split("-").map(Number); return `${dd} ${MON[m - 1]}`; };

export function Toast() {
  return toast.value ? <div class="toast" role="status">{toast.value}</div> : null;
}

export function Dots7({ on, label }: { on: boolean[]; label: string }) {
  return <div class="dots7" role="img" aria-label={`${label}: ${on.filter(Boolean).length} of 7 days`}>{on.map((x, i) => <i key={i} class={x ? "on" : ""} />)}</div>;
}

/** Horizontally swiped cards with page dots, like the MyFitnessPal dashboard. */
export function Carousel({ children, labels }: { children: preact.ComponentChildren[]; labels: string[] }) {
  const [i, setI] = useState(0);
  let el: HTMLDivElement | null = null;
  const onScroll = (e: Event) => {
    const d = e.currentTarget as HTMLDivElement;
    setI(Math.round(d.scrollLeft / Math.max(1, d.clientWidth)));
  };
  const goTo = (n: number) => { const d = el; if (d) d.scrollTo({ left: n * d.clientWidth, behavior: "smooth" }); };
  return (
    <div>
      <div class="carousel" ref={(r) => { el = r; }} onScroll={onScroll}>{children}</div>
      <div class="pdots">{labels.map((l, n) => <button key={l} aria-label={`Show ${l}`} aria-current={n === i ? "true" : undefined} onClick={() => goTo(n)} />)}</div>
    </div>
  );
}
