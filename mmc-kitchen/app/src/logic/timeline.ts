import type { Product, Step } from "../data";

/**
 * Prep-day timeline. One cook, shared equipment. Steps inside a recipe run in order.
 * Active steps need the cook. Passive steps (pressure cooking, oven, simmering) free the cook,
 * so another recipe's active steps fit around them. Times for active steps grow with portions
 * (more chopping, browning in batches). These are estimates, not measurements.
 */
export const CAPACITY: Record<string, number> = {
  "pressure cooker": 1, "slow cooker": 1, oven: 2, "air fryer": 1, stovetop: 2, Nutribullet: 1, Ooni: 1,
};

export type Task = { recipe: string; step: number; text: string; eq: string; start: number; end: number; active: boolean };
export type Timeline = { tasks: Task[]; total: number; activeMinutes: number };

export function scaledMinutes(s: Step, portions: number): number {
  if (s.p) return s.min;
  const f = s.eq === "bench" ? 0.6 + 0.4 * portions : s.eq === "stovetop" ? 0.7 + 0.3 * portions : 0.85 + 0.15 * portions;
  return Math.max(1, Math.round(s.min * Math.min(f, 3)));
}

/** A passive pressure-cooker rice step can move to the stove when the cooker is busy. */
function alternative(s: Step): string | null {
  return s.eq === "pressure cooker" && /on the stove/i.test(s.t) ? "stovetop" : null;
}

/** Rice, pasta or potatoes cooking on the side: the recipe carries on, only the final step waits. */
export const isSide = (s: Step) => s.p && /^(Rinse|Cook the|Boil|Meanwhile)/.test(s.t);

export function schedule(recipes: { p: Product; portions: number }[]): Timeline {
  type Job = { sku: string; steps: Step[]; next: number; readyAt: number; sideEnd: number; remaining: number; portions: number };
  const jobs: Job[] = recipes.map(({ p, portions }) => ({
    sku: p.sku, steps: p.method, next: 0, readyAt: 0, sideEnd: 0, portions,
    remaining: p.method.reduce((a, s) => a + scaledMinutes(s, portions), 0),
  }));
  const tasks: Task[] = [];
  const running: { eq: string; end: number; active: boolean }[] = [];
  const left = (j: Job) => j.next < j.steps.length;
  const isReady = (j: Job, t: number) =>
    left(j) && j.readyAt <= t && (j.next < j.steps.length - 1 || j.sideEnd <= t);
  let t = 0;
  for (let guard = 0; jobs.some(left) && guard < 10000; guard++) {
    const live = running.filter((r) => r.end > t);
    let cookBusy = live.some((r) => r.active);
    const used = (eq: string) => live.filter((r) => r.eq === eq).length;
    for (let progress = true; progress; ) {
      progress = false;
      const ready = jobs.filter((j) => isReady(j, t)).sort((a, b) =>
        (b.steps[b.next].p ? 1 : 0) - (a.steps[a.next].p ? 1 : 0) || b.remaining - a.remaining);
      for (const j of ready) {
        const s = j.steps[j.next];
        if (!s.p && cookBusy) continue;
        let eq = s.eq;
        const cap = CAPACITY[eq];
        if (cap !== undefined && used(eq) >= cap) {
          const alt = alternative(s);
          if (alt && used(alt) < (CAPACITY[alt] ?? 99)) eq = alt;
          else continue;
        }
        const m = scaledMinutes(s, j.portions);
        tasks.push({ recipe: j.sku, step: j.next + 1, text: s.t, eq, start: t, end: t + m, active: !s.p });
        const r = { eq, end: t + m, active: !s.p };
        running.push(r);
        live.push(r);
        if (isSide(s)) j.sideEnd = Math.max(j.sideEnd, t + m);
        else j.readyAt = t + m;
        j.remaining -= m;
        j.next += 1;
        if (!s.p) cookBusy = true;
        progress = true;
        break;
      }
    }
    const future = [...running.map((r) => r.end), ...jobs.filter(left).flatMap((j) => [j.readyAt, j.sideEnd])]
      .filter((x) => x > t);
    if (!future.length) break;
    t = Math.min(...future);
  }
  const total = tasks.reduce((a, x) => Math.max(a, x.end), 0);
  const activeMinutes = tasks.filter((x) => x.active).reduce((a, x) => a + x.end - x.start, 0);
  tasks.sort((a, b) => a.start - b.start || a.recipe.localeCompare(b.recipe));
  return { tasks, total, activeMinutes };
}

export function clock(startHHMM: string, minutes: number): string {
  const [h, m] = startHHMM.split(":").map(Number);
  const x = h * 60 + m + minutes;
  const hh = Math.floor(x / 60) % 24, mm = x % 60;
  const ap = hh >= 12 ? "pm" : "am";
  return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${ap}`;
}
