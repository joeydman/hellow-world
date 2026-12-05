// Render the Android launcher icons and splash screens from the app's own icon artwork.
//   node scripts/android-icons.mjs
import { createRequire } from "node:module";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const { chromium } = createRequire(import.meta.url)("playwright");

const RES = new URL("../android/app/src/main/res/", import.meta.url).pathname;
const GREEN = "#1f6f4a", CREAM = "#f7f6f2";
const glyph = (fill) => `<rect x="112" y="200" width="288" height="176" rx="28" fill="${fill}"/><rect x="96" y="168" width="320" height="40" rx="20" fill="${fill}"/><rect x="232" y="128" width="48" height="48" rx="12" fill="${fill}"/>`;
const svg = {
  square: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="${GREEN}"/>${glyph(CREAM)}</svg>`,
  round: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><circle cx="256" cy="256" r="256" fill="${GREEN}"/><g transform="translate(256 256) scale(.86) translate(-256 -252)">${glyph(CREAM)}</g></svg>`,
  // Adaptive icon foreground: glyph inside the central 66 of 108 units, transparent around it.
  fg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><g transform="translate(256 256) scale(.55) translate(-256 -252)">${glyph(CREAM)}</g></svg>`,
};
const DENS = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const browser = await chromium.launch();
const page = await browser.newPage();
async function render(markup, w, h, bg = "transparent") {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<html><body style="margin:0;background:${bg}">${markup}</body></html>`);
  return page.screenshot({ omitBackground: bg === "transparent", clip: { x: 0, y: 0, width: w, height: h } });
}
const sized = (s, n) => s.replace("<svg ", `<svg width="${n}" height="${n}" style="display:block" `);
for (const [d, k] of Object.entries(DENS)) {
  const dir = join(RES, `mipmap-${d}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "ic_launcher.png"), await render(sized(svg.square, 48 * k), 48 * k, 48 * k));
  writeFileSync(join(dir, "ic_launcher_round.png"), await render(sized(svg.round, 48 * k), 48 * k, 48 * k));
  writeFileSync(join(dir, "ic_launcher_foreground.png"), await render(sized(svg.fg, 108 * k), 108 * k, 108 * k));
}
// Splash: icon centred on the app's cream background.
const splash = async (w, h) => render(`<div style="width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center">${sized(svg.square, Math.round(Math.min(w, h) * 0.28))}</div>`, w, h, CREAM);
const SPL = { mdpi: [320, 480], hdpi: [480, 800], xhdpi: [720, 1280], xxhdpi: [960, 1600], xxxhdpi: [1280, 1920] };
for (const [d, [w, h]] of Object.entries(SPL)) {
  writeFileSync(join(RES, `drawable-port-${d}`, "splash.png"), await splash(w, h));
  writeFileSync(join(RES, `drawable-land-${d}`, "splash.png"), await splash(h, w));
}
writeFileSync(join(RES, "drawable", "splash.png"), await splash(480, 800));
writeFileSync(join(RES, "values", "ic_launcher_background.xml"),
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${GREEN.toUpperCase()}</color>\n</resources>\n`);
await browser.close();
console.log("Android icons and splash screens written.");
