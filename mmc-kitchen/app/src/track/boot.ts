/** Startup hooks for native features: Garmin auto-sync, home-screen widgets and deep links. */
import { effect } from "@preact/signals";
import { tset } from "./db";
import { IS_ANDROID } from "./native";

let syncing = false;
export async function maybeSync() {
  const g = tset.value.garmin;
  if (!IS_ANDROID || !g.key || !g.auto || syncing) return;
  if (g.lastSync && Date.now() - Date.parse(g.lastSync) < 3 * 3600000) return;
  syncing = true;
  try { const { sync } = await import("./garmin"); await sync(); } catch { /* shown on the Garmin page next time */ } finally { syncing = false; }
}

/** mmck://diary/2026-12-06 and similar links from widgets open that screen. */
export async function routeFromUrl(url: string) {
  const m = url.match(/^mmck:\/\/(?:app\/)?(.+)$/);
  if (!m) return;
  const { today, defaultMeal } = await import("./model");
  const parts = m[1].replace(/^\/+/, "").split("/").map((p) => (p === "today" ? today.value : p === "now" ? String(defaultMeal()) : p));
  if (parts[0] === "weigh") {
    location.hash = "#/today";
    const { weighIn } = await import("../views/Today");
    weighIn(today.value);
    return;
  }
  location.hash = "#/" + parts.join("/");
}

export async function initNative() {
  if (!IS_ANDROID) return;
  const { App } = await import("@capacitor/app");
  App.addListener("resume", () => { void maybeSync(); });
  App.addListener("appUrlOpen", ({ url }) => { void routeFromUrl(url); });
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    void LocalNotifications.addListener("localNotificationActionPerformed", (a) => {
      const url = (a.notification.extra as { url?: string } | undefined)?.url;
      if (url) void routeFromUrl(url);
    });
  } catch { /* plugin missing in a browser build */ }
  const launch = await App.getLaunchUrl();
  if (launch?.url) await routeFromUrl(launch.url);
  void maybeSync();
  const { pushWidgets } = await import("./widgetdata");
  effect(() => { pushWidgets(); });
}
