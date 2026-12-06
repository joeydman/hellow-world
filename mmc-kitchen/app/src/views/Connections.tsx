import { useState } from "preact/hooks";
import { custom, deleteCustom, garminList, setT, tset } from "../track/db";
import { forgetToken, sync, type SyncLog } from "../track/garmin";
import { IS_ANDROID } from "../track/native";
import { E, EU, say, today, defaultMeal } from "../track/model";
import { customToFood } from "../track/foods";
import { val, KJ_PER_KCAL } from "../track/nutrients";
import { go } from "../ui";
import { openFood } from "./AddFood";

const Back = () => <button class="btn ghost" style="padding-left:0" onClick={() => go("more")}>Back</button>;

export function GarminSettings() {
  const s = tset.value.garmin;
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<SyncLog | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const run = async (days?: number) => {
    setBusy("Starting"); setErr(null); setLog(null);
    const r = await sync({ days, onStep: setBusy });
    setBusy(null); setLog(r.log); setErr(r.error || null);
    if (r.ok) say("Garmin synced");
  };
  const saveKey = () => {
    if (key.trim().length < 10) { say("That key looks too short"); return; }
    forgetToken();
    setT((x) => { x.garmin.key = key.trim(); });
    setKey("");
    say("Key saved on this phone");
  };
  return (
    <div>
      <Back />
      <h1>Garmin Connect</h1>
      {!IS_ANDROID && <p class="banner">Garmin sync runs in the Android app. Garmin does not allow its API to be called from a web page.</p>}
      <div class="card stack">
        <h2>API key</h2>
        {s.key ? (
          <>
            <p>A key is saved on this phone, ending in <strong>{s.key.slice(-4)}</strong>.</p>
            <div class="row">
              <button class="btn" onClick={() => { forgetToken(); setT((x) => { x.garmin.key = ""; }); say("Key removed"); }}>Remove key</button>
            </div>
          </>
        ) : (
          <>
            <p class="muted">Paste your Garmin Connect Personal API key. It is kept in this app's private storage on this phone only. It is never included in backups or sent anywhere except Garmin.</p>
            <label class="field"><span>Personal API key</span><input type="password" autoComplete="off" value={key} onInput={(e) => setKey((e.target as HTMLInputElement).value)} /></label>
            <button class="btn primary" onClick={saveKey}>Save key</button>
          </>
        )}
      </div>
      <div class="card stack">
        <h2>Sync</h2>
        <p class="muted">Pulls daily calories (total, active, resting), steps and step goal, resting heart rate, stress, intensity minutes, floors, sleep, HRV, Body Battery, VO2 max, weigh-ins from a Garmin scale, and your workouts. First sync covers 60 days, then only new days.</p>
        <p class="tiny">Last sync: {s.lastSync ? s.lastSync.replace("T", " ").slice(0, 16) : "never"}. {garminList.value.length} days stored.</p>
        <label class="row" style="min-height:44px"><input type="checkbox" checked={s.auto} onChange={(e) => setT((x) => { x.garmin.auto = (e.target as HTMLInputElement).checked; })} style="width:24px;height:24px" /> Sync when the app opens (at most every 3 hours)</label>
        <div class="row">
          <button class="btn primary" disabled={!s.key || !!busy} onClick={() => run()}>{busy ? `Syncing: ${busy}` : "Sync now"}</button>
          <button class="btn" disabled={!s.key || !!busy} onClick={() => run(60)}>Resync 60 days</button>
        </div>
        {err && <p class="bad">{err}</p>}
        {log && <ul class="list">{log.map((l) => <li key={l.step} class="row between" style="min-height:36px"><span>{l.step}</span><span class={l.ok ? "good" : "bad"}>{l.ok ? "OK" : l.note}</span></li>)}</ul>}
        <p class="tiny">Requests are spaced one a second. If a line shows an error, that data type is not available to your key; everything else still syncs. Exact replies are under Progress, Garmin, Raw data.</p>
      </div>
      <div class="card stack">
        <h3>How the app uses Garmin numbers</h3>
        <p class="muted">Steps, sleep, heart rate and workouts are shown as they come. Calories burned start your burn estimate, then give way to your own intake and weight data, because wrist devices can be 30% or more out on calories. Progress, Energy shows how far your watch is from your data once there is enough.</p>
      </div>
    </div>
  );
}

export function MyFoods() {
  const cs = custom.value;
  return (
    <div>
      <Back />
      <h1>My foods</h1>
      <div class="row" style="margin-bottom:8px"><a class="btn primary" href={`#/add/${today.value}/${defaultMeal()}/create`}>Create food</a></div>
      {!cs.length && <p class="muted card">Foods you create, scan or find online are kept here and work offline.</p>}
      <ul class="list card" style="padding:0 14px">
        {cs.map((c) => {
          const s = c.servings[0];
          const kc = val(c.per100, "kj") / KJ_PER_KCAL * (s ? s[1] / 100 : 1);
          return (
            <li key={c.id}><div class="item">
              <button class="grow" style="background:none;border:0;text-align:left;cursor:pointer;min-height:44px;padding:0" onClick={() => openFood(customToFood(c), today.value, defaultMeal())}>
                <span class="t">{c.name}</span><br /><span class="s">{[c.brand, c.src === "off" ? "Open Food Facts" : c.src === "usda" ? "USDA" : "Label", c.barcode, `${E(kc)} ${EU()} ${s ? `per ${s[0]}` : "per 100 g"}`].filter(Boolean).join(", ")}</span>
              </button>
              <button class="btn ghost small" onClick={() => { deleteCustom(c.id); say("Deleted"); }} aria-label={`Delete ${c.name}`}>Delete</button>
            </div></li>
          );
        })}
      </ul>
    </div>
  );
}
