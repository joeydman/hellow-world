// Phone-width check of the built PWA: no horizontal scroll at 360 px, tap targets at least 44 px,
// no console errors, and a screenshot of each screen.
//   node tests/e2e.mjs [distDir] [screenshotDir]
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright"); // the pre-installed global Playwright
import { createServer } from "node:http";
import { readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, extname, resolve } from "node:path";

const dist = resolve(process.argv[2] || "dist");
const shots = resolve(process.argv[3] || "../reports/screenshots/phase3");
mkdirSync(shots, { recursive: true });
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const server = createServer((req, res) => {
  let p = join(dist, decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (p.endsWith("/")) p = join(p, "index.html");
  if (!existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream" });
  res.end(readFileSync(p));
}).listen(0);
const base = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch();
const problems = [];
for (const scheme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2, colorScheme: scheme });
  const page = await ctx.newPage();
  page.on("console", (m) => m.type() === "error" && problems.push(`[${scheme}] console: ${m.text()}`));
  page.on("pageerror", (e) => problems.push(`[${scheme}] page error: ${e.message}`));
  await page.goto(base + "#/home");
  await page.getByText("Fill the week for me").click();

  const screens = [["home", "#/home"], ["plan", "#/plan"], ["shop", "#/shop/sun"], ["prep", "#/prep/wed"], ["menu", "#/menu"],
    ["detail", "#/menu/CH055"], ["more", "#/more"], ["evidence", "#/more/evidence"], ["settings", "#/more/settings"], ["log", "#/more/log"]];
  for (const [name, hash] of screens) {
    await page.goto(base + hash);
    await page.waitForTimeout(150);
    const r = await page.evaluate(() => {
      const sw = document.documentElement.scrollWidth, cw = document.documentElement.clientWidth;
      const small = [];
      for (const el of document.querySelectorAll("button, a, input, select, summary, label.tick, label.btn")) {
        const b = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!b.width || !b.height || cs.visibility === "hidden" || el.closest("[hidden]")) continue;
        if (el.matches("input[type=checkbox]") && el.closest("label")) continue; // the whole row is the target
        if (el.closest(".tiny") && el.tagName === "A" && el.closest("li")) continue; // inline source link inside text
        if (b.height < 43.5 || (b.width < 43.5 && !el.closest(".chips"))) small.push(`${el.tagName.toLowerCase()} "${(el.textContent || el.getAttribute("aria-label") || "").trim().slice(0, 30)}" ${Math.round(b.width)}x${Math.round(b.height)}`);
      }
      // The page hides horizontal overflow, so also look for anything that sticks out past the right edge.
      const out = [...document.querySelectorAll("main *")].filter((el) => {
        if (el.closest(".chips, .scroll-x, .sheet-bg")) return false;
        const b = el.getBoundingClientRect();
        return b.width > 0 && b.right > cw + 1;
      }).slice(0, 3).map((el) => `${el.tagName.toLowerCase()}.${el.className} right ${Math.round(el.getBoundingClientRect().right)}`);
      return { overflow: sw > cw ? `${sw} > ${cw}` : out.length ? out.join("; ") : null, small };
    });
    if (r.overflow) problems.push(`[${scheme}] ${name}: horizontal scroll ${r.overflow}`);
    for (const s of r.small) problems.push(`[${scheme}] ${name}: small tap target ${s}`);
    if (scheme === "light" || ["home", "detail", "prep"].includes(name)) {
      const full = name !== "menu";
      if (full) await page.addStyleTag({ content: "nav.tabs{display:none!important}" }); // fixed bar would land mid-page
      await page.screenshot({ path: join(shots, `${name}-${scheme}.png`), fullPage: full });
    }
  }
  // Interaction smoke test: log a meal and tick a shopping item.
  await page.goto(base + "#/plan");
  await page.getByRole("button", { name: "Log this meal" }).first().click();
  await page.getByRole("button", { name: "Cooked" }).click();
  await page.getByRole("button", { name: "4" }).click();
  await page.getByRole("button", { name: "Save" }).click();
  if (!(await page.getByText("cooked 4/5").count())) problems.push(`[${scheme}] logging a meal did not show in the plan`);
  await page.goto(base + "#/shop/sun");
  const box = page.locator("label.tick").first();
  await box.click();
  if (!(await box.evaluate((el) => el.classList.contains("done")))) problems.push(`[${scheme}] ticking a shopping item failed`);
  await ctx.close();
}
await browser.close();
server.close();
console.log(problems.length ? problems.join("\n") : "All checks passed: no horizontal scroll at 360 px, tap targets 44 px or more, no console errors.");
process.exit(problems.length ? 1 : 0);
