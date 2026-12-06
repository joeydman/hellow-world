/** MyFitnessPal history import, reminders and appearance. */
import { useState } from "preact/hooks";
import { days, importHistory, setT, tset } from "../track/db";
import { mergeMfp, parseMfp, type MfpResult } from "../track/mfp";
import { say } from "../track/model";
import { IS_ANDROID } from "../track/native";
import { go } from "../ui";

const Back = () => <button class="btn ghost" style="padding-left:0" onClick={() => go("more")}>Back</button>;

export function MfpImport() {
  const [lb, setLb] = useState(false);
  const [res, setRes] = useState<{ name: string; r: MfpResult }[]>([]);
  const read = async (files: FileList | null) => {
    if (!files) return;
    const out: { name: string; r: MfpResult }[] = [];
    for (const f of Array.from(files)) out.push({ name: f.name, r: parseMfp(await f.text(), { lb }) });
    setRes(out);
  };
  const ok = res.filter((x) => x.r.kind !== "unknown" && x.r.rows);
  const apply = () => {
    let next = days.value;
    const ws = [];
    for (const { r } of ok) { next = mergeMfp(next, r); ws.push(...r.weights); }
    importHistory(next, ws);
    say("MyFitnessPal history imported");
    setRes([]);
  };
  const KIND = { nutrition: "food diary", weight: "weights", exercise: "exercise", unknown: "not recognised" } as const;
  return (
    <div class="stack">
      <Back />
      <h1>Import from MyFitnessPal</h1>
      <div class="card stack">
        <p>In MyFitnessPal on the web: Settings, then Export data. You get an email with a zip file. Unzip it and pick the CSV files here.</p>
        <p class="muted">Nutrition Summary brings in each meal's total for each day (calories, protein, fat, saturated fat, carbohydrate, fibre, sugar, sodium, cholesterol). Measurement Summary brings in weights. Exercise Summary brings in workouts. Individual foods are not in the export, so each meal shows as one line.</p>
        <label class="row"><input type="checkbox" checked={lb} onChange={(e) => setLb((e.target as HTMLInputElement).checked)} style="width:22px;height:22px" /> My MyFitnessPal weights are in pounds</label>
        <input type="file" accept=".csv,text/csv" multiple onChange={(e) => read((e.target as HTMLInputElement).files)} aria-label="Choose CSV files" />
      </div>
      {res.length > 0 && (
        <div class="card stack">
          <h2>Ready to import</h2>
          <ul class="list">{res.map(({ name, r }) => (
            <li key={name}><div class="item"><span class="grow"><span class="t">{name}</span><br />
              <span class="s">{KIND[r.kind]}{r.rows ? `, ${r.rows.toLocaleString("en-AU")} rows` : ""}{r.skipped ? `, ${r.skipped} skipped` : ""}</span></span></div></li>
          ))}</ul>
          <p class="tiny">Imported meals are marked "MyFitnessPal import". Importing again replaces them. Weights you entered here are never overwritten. Past days with at least 3 meals and 1,200 kcal count as complete, so your burn estimate can learn from your MyFitnessPal history straight away. Open any day you know was partly logged and tap "leave this day out".</p>
          <button class="btn primary" disabled={!ok.length} onClick={apply}>Import</button>
        </div>
      )}
    </div>
  );
}

// ---------- reminders ----------
async function schedule(r: { weigh: string | null; log: string | null }): Promise<string> {
  if (!IS_ANDROID) return "Reminders work in the Android app. In a browser, use your phone's alarm.";
  const { LocalNotifications } = await import("@capacitor/local-notifications");
  const perm = await LocalNotifications.requestPermissions();
  if (perm.display !== "granted") return "Notifications are off for this app. Turn them on in Android settings.";
  await LocalNotifications.cancel({ notifications: [{ id: 101 }, { id: 102 }] });
  const items = [];
  const at = (t: string) => { const [h, m] = t.split(":").map(Number); return { hour: h, minute: m }; };
  if (r.weigh) items.push({ id: 101, title: "Weigh in", body: "Step on the scale before breakfast. The trend needs daily readings.", schedule: { on: at(r.weigh), allowWhileIdle: true }, extra: { url: "mmck://weigh" } });
  if (r.log) items.push({ id: 102, title: "Log today's food", body: "Two minutes now keeps your burn estimate honest.", schedule: { on: at(r.log), allowWhileIdle: true }, extra: { url: "mmck://diary/today" } });
  if (items.length) await LocalNotifications.schedule({ notifications: items });
  return items.length ? "Reminders set" : "Reminders off";
}

export function Reminders() {
  const r = tset.value.reminders;
  const [weigh, setWeigh] = useState(r.weigh || "07:00");
  const [log, setLog] = useState(r.log || "20:00");
  const [on, setOn] = useState({ weigh: !!r.weigh, log: !!r.log });
  const save = async () => {
    const next = { weigh: on.weigh ? weigh : null, log: on.log ? log : null };
    setT((s) => { s.reminders = { ...s.reminders, ...next }; });
    say(await schedule(next));
  };
  return (
    <div class="stack">
      <Back />
      <h1>Reminders</h1>
      <div class="card stack">
        <label class="row"><input type="checkbox" checked={on.weigh} onChange={(e) => setOn({ ...on, weigh: (e.target as HTMLInputElement).checked })} style="width:22px;height:22px" /><span class="grow">Weigh-in reminder</span>
          <input type="time" value={weigh} style="max-width:130px" onChange={(e) => setWeigh((e.target as HTMLInputElement).value)} aria-label="Weigh-in time" /></label>
        <label class="row"><input type="checkbox" checked={on.log} onChange={(e) => setOn({ ...on, log: (e.target as HTMLInputElement).checked })} style="width:22px;height:22px" /><span class="grow">Log food reminder</span>
          <input type="time" value={log} style="max-width:130px" onChange={(e) => setLog((e.target as HTMLInputElement).value)} aria-label="Logging time" /></label>
        <p class="tiny">Daily weighing and daily logging are the two habits most linked with steady progress (Steinberg 2015; Burke 2011).</p>
        <button class="btn primary" onClick={save}>Save</button>
      </div>
      <div class="card stack">
        <label class="field"><span>Remind me to back up every</span>
          <select value={String(tset.value.reminders.backupDays)} onChange={(e) => setT((s) => { s.reminders.backupDays = Number((e.target as HTMLSelectElement).value); })}>
            {[7, 14, 30, 0].map((d) => <option key={d} value={d}>{d ? `${d} days` : "Never"}</option>)}
          </select></label>
        <p class="tiny">Your diary lives only on this phone. A backup file is the only copy if the phone is lost or the app is removed.</p>
      </div>
    </div>
  );
}

export function Appearance() {
  const s = tset.value;
  const split = s.mealSplit;
  const names = ["Breakfast", "Lunch", "Dinner", "Snacks"];
  const setSplit = (i: number, pct: number) => setT((x) => {
    const v = [...x.mealSplit] as [number, number, number, number];
    v[i] = Math.max(0, Math.min(100, pct)) / 100;
    x.mealSplit = v;
  });
  const total = Math.round(split.reduce((a, b) => a + b, 0) * 100);
  return (
    <div class="stack">
      <Back />
      <h1>Appearance and diary</h1>
      <div class="card stack">
        <label class="field"><span>Your name</span><input type="text" value={s.name} onChange={(e) => setT((x) => { x.name = (e.target as HTMLInputElement).value.trim() || "Joseph"; })} /></label>
        <span class="muted">Theme</span>
        <div class="seg" role="group" aria-label="Theme">
          {(["dark", "light", "system"] as const).map((t) => <button key={t} aria-pressed={s.theme === t} onClick={() => setT((x) => { x.theme = t; })}>{t === "dark" ? "Dark" : t === "light" ? "Light" : "Match phone"}</button>)}
        </div>
      </div>
      <div class="card stack">
        <h2>Meal goals</h2>
        <p class="muted">How your daily goal is split across meals in the diary.</p>
        {names.map((n, i) => (
          <label key={n} class="row"><span class="grow">{n}</span>
            <input type="number" inputMode="numeric" style="max-width:90px" value={Math.round(split[i] * 100)} onChange={(e) => setSplit(i, Number((e.target as HTMLInputElement).value))} aria-label={`${n} percent`} /> %</label>
        ))}
        <p class={`tiny${total !== 100 ? " bad" : ""}`}>Total {total}%{total !== 100 ? ". Make it add to 100%." : ""}</p>
      </div>
    </div>
  );
}
