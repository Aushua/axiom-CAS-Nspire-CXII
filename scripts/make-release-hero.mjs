// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A release's hero for What's new: a grid of tiles round a big wordmark, each tile one
 * thing the release brings, drawn from real pieces of the app. `npm run dev`, then
 * `node scripts/make-release-hero.mjs 0.4.0`. Writes assets/changelog/<version>.png
 * (2400 × 1500); the release's first line in CHANGELOG.md names it.
 *
 * The pieces are captured from the running app at 2× (a document built through the
 * assistant's tools, caught with a stand-in for WebMCP as readme-shots.mjs does, so no
 * model or key is used), then laid out as HTML on the dev server's origin, which lends
 * the page its own fonts.
 */
import { chromium } from "playwright";
import { mkdirSync, readFileSync } from "node:fs";

const VERSION = process.argv[2] ?? "0.4.0";
const MONTH = process.argv[3] ?? new Date().toLocaleDateString("en-AU", { month: "long", year: "numeric" });
const URL = process.env.AXIOM_DEV_URL ?? "http://localhost:5173";
const TMP = "/tmp/axiom-hero";
const OUT = `assets/changelog/${VERSION}.png`;
mkdirSync(TMP, { recursive: true });
mkdirSync("assets/changelog", { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, serviceWorkers: "block", colorScheme: "dark" });
await context.addInitScript(() => {
  window.__tools = {};
  document.modelContext = {
    registerTool(t) {
      window.__tools[t.name] = t;
    },
    unregisterTool(n) {
      delete window.__tools[n];
    },
  };
});
const page = await context.newPage();

const boot = async (query = "") => {
  await page.goto(`${URL}/${query}`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 60_000 });
  await page.getByText("Engine ready").first().waitFor({ timeout: 60_000 });
};
const tool = async (name, args = {}) => {
  const r = await page.evaluate(([n, a]) => window.__tools[n].execute(a), [name, args]);
  if (r.isError) throw new Error(`${name}: ${r.content[0].text}`);
  return r.content[0].text;
};
const settle = async (ms = 900) => {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(ms);
};
const shot = async (locator, name) => {
  await settle();
  await locator.screenshot({ path: `${TMP}/${name}.png` });
  console.log(`captured ${name}`);
};
const screen = () => page.locator(".aspect-4\\/3.bg-casScreen").first();
const addonsMenu = async (item) => {
  await page.locator('button[aria-label="Add-ons"]').first().click();
  await page.getByRole("menuitem", { name: item }).first().click();
};

// HERO_LAYOUT_ONLY=1 lays out the pieces already captured, to work on the layout alone.
if (!process.env.HERO_LAYOUT_ONLY) {
await page.goto(URL, { waitUntil: "domcontentloaded" });
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem("axiom.addons", JSON.stringify(["ai", "practice", "handheld-extended"]));
});
await boot();
await page.waitForFunction(() => window.__tools?.calculate, null, { timeout: 30_000 });

// A Graphs page with Analyze Graph's marks on it.
await tool("new_document", { first_page: "graphs", name: "Release" });
await tool("plot_function", { expression: "x^3/4-x^2-x/2+3" });
await tool("plot_function", { expression: "2*sin(x)" });
await tool("set_window", { xmin: -3.5, xmax: 5.5, ymin: -4, ymax: 5 });
await tool("analyze_graph", { type: "zero", fn: 1, lower: -3, upper: -1 }).catch(() => undefined);
await tool("analyze_graph", { type: "maximum", fn: 1, lower: -2, upper: 1 }).catch(() => undefined);
await tool("analyze_graph", { type: "minimum", fn: 1, lower: 1, upper: 5 }).catch(() => undefined);
await shot(screen(), "graphs");

// The Share panel, with its QR code.
await tool("add_page", { app: "calculator" });
await tool("calculate", { entries: ["solve(x^2-5x+6=0,x)", "factor(x^3-6x^2+11x-6)"] });
await page.getByRole("button", { name: "Share", exact: true }).first().click();
await page.getByLabel("Share link").waitFor();
// The link is made from the page's own address; show the one a student would see.
await page.getByLabel("Share link").evaluate((el) => (el.value = el.value.replace(location.origin, "https://useaxiom.app")));
await page.waitForTimeout(1500);
await shot(page.getByRole("dialog").filter({ has: page.getByLabel("Share link") }).first(), "share");
await page.keyboard.press("Escape");

// The command palette, searched.
await settle(400);
await page.keyboard.press("Control+Shift+K");
const palette = page.getByRole("dialog").filter({ has: page.getByRole("listbox") }).first();
await palette.waitFor();
await page.keyboard.type("theme");
await shot(palette, "palette");
await page.keyboard.press("Escape");

// Practice's panel.
await settle(400);
await addonsMenu("Practice");
await shot(page.getByRole("complementary", { name: "Practice" }), "practice");
await page.getByRole("complementary", { name: "Practice" }).getByRole("button", { name: /close/i }).first().click().catch(() => page.keyboard.press("Escape"));

// The store.
await settle(400);
await addonsMenu("Browse add-ons");
await page.getByRole("dialog", { name: "Add-ons" }).waitFor();
// The Featured banner slides in: wait for it to settle.
await page.waitForTimeout(3000);
await shot(page.getByRole("dialog", { name: "Add-ons" }), "store");

// A handheld on the cable: the simulated CX II's screen through Handheld Extended.
await boot("?simcalc");
await addonsMenu("Handheld Extended");
await page.locator('button:has-text("Connect handheld")').first().click();
const hx = page.getByRole("complementary", { name: "Handheld Extended" });
await hx.getByText("Examples").waitFor({ timeout: 20_000 });
await hx.getByRole("tab", { name: "Files" }).click();
await page.waitForTimeout(1500);
await shot(hx, "handheld");

// Three themes, each on the Home screen.
for (const theme of ["paper", "graphite", "split"]) {
  await page.evaluate((t) => {
    localStorage.setItem("axiom.theme", JSON.stringify(t));
    localStorage.setItem("axiom.addons", "[]");
  }, theme);
  await boot();
  await page.screenshot({ path: `${TMP}/theme-${theme}.png`, scale: "css" });
  console.log(`captured theme-${theme}`);
}

}

// ── The layout ────────────────────────────────────────────────────────────────
const img = (name) => `data:image/png;base64,${readFileSync(`${TMP}/${name}.png`).toString("base64")}`;
const icon = `data:image/svg+xml;base64,${readFileSync("public/icon.svg").toString("base64")}`;
const [major, minor] = VERSION.split(".");

const html = `<!doctype html><html><head><style>
  @import url("/node_modules/@fontsource-variable/outfit/index.css");
  @import url("/src/fonts-math.css");
  * { box-sizing: border-box; margin: 0 }
  html, body { width: 1600px; height: 1000px; background: transparent; overflow: hidden }
  body { font-family: "Outfit Variable", system-ui, sans-serif; color: #f2f2f2; -webkit-font-smoothing: antialiased }
  /* Three columns, each cut to suit its pictures: 456 · 304 + 304 · 456 wide, 16 apart. */
  .grid { position: absolute; inset: 16px }
  .t { position: absolute; overflow: hidden; border-radius: 30px; background: #18181a; border: 1px solid #ffffff10;
    display: flex; flex-direction: column; align-items: center }
  .cap { font-size: 29px; font-weight: 500; letter-spacing: -0.01em; text-align: center; line-height: 1.15; padding: 0 20px }
  .top .cap { margin-top: 24px } .bottom { justify-content: flex-end } .bottom .cap { margin-bottom: 24px }
  .blue { background: linear-gradient(160deg, #1d4fb8 0%, #2c64c8 45%, #3f8fd6 100%); border-color: #ffffff22 }
  .white { background: #f6f6f4; color: #111; border-color: #ffffff }
  .shot { display: block; border-radius: 14px; box-shadow: 0 18px 50px #00000080, 0 0 0 1px #ffffff14 }
  .crop { overflow: hidden; border-radius: 16px; box-shadow: 0 18px 50px #00000080, 0 0 0 1px #ffffff14 }
  .crop img { display: block; width: 100% }
</style></head><body><div class="grid">

  <!-- Left: Graphs, the palette, Share. -->
  <div class="t white top" style="left:0; top:0; width:456px; height:420px">
    <div class="cap">Analyze Graph, on screen</div>
    <div style="position:absolute; left: 30px; right: 30px; top: 82px"><img class="shot" style="width:100%; border-radius: 10px; box-shadow: 0 0 0 1px #00000014, 0 14px 40px #00000026" src="${img("graphs")}"></div>
  </div>
  <div class="t top" style="left:0; top:436px; width:456px; height:532px">
    <div class="cap">Share a document as a link</div>
    <!-- Zoomed a little, so the popover's own border and corners fall outside the crop. -->
    <div class="crop" style="position:absolute; width: 380px; left: 50%; transform: translateX(-50%); top: 82px"><img style="width: 110%; max-width: none; margin: -5% 0 0 -5%" src="${img("share")}"></div>
  </div>

  <!-- Centre: palette and themes over the wordmark, the version and Practice under it. -->
  <div class="t top" style="left:472px; top:0; width:304px; height:290px">
    <div class="cap">Command palette</div>
    <div class="crop" style="position:absolute; width: 420px; left: 34px; top: 82px"><img src="${img("palette")}"></div>
  </div>
  <div class="t top" style="left:792px; top:0; width:304px; height:290px">
    <div class="cap">Nine themes</div>
    <div style="position:absolute; left: 26px; right: 26px; top: 82px; display:grid; gap: 10px">
      <img class="shot" style="width:78%; border-radius:10px" src="${img("theme-paper")}">
      <img class="shot" style="width:78%; border-radius:10px; margin-left:22%; margin-top:-88px" src="${img("theme-graphite")}">
    </div>
  </div>

  <div class="t" style="left:472px; top:306px; width:624px; height:396px; justify-content:center; background:
      radial-gradient(120% 90% at 85% 10%, #6fb6ef55, transparent 55%),
      linear-gradient(150deg, #0f2f7a 0%, #1f55bd 48%, #2f7fd0 100%); border-color:#ffffff26">
    <svg width="100%" height="100%" viewBox="0 0 744 390" preserveAspectRatio="none" style="position:absolute; inset:0">
      <defs>
        <pattern id="g" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#ffffff" stroke-opacity="0.07"/></pattern>
        <linearGradient id="streak" x1="0" x2="1"><stop offset="0" stop-color="#bfe3ff" stop-opacity="0"/><stop offset="0.5" stop-color="#e6f4ff" stop-opacity="0.9"/><stop offset="1" stop-color="#bfe3ff" stop-opacity="0"/></linearGradient>
        <filter id="glow"><feGaussianBlur stdDeviation="7"/></filter>
      </defs>
      <rect width="744" height="390" fill="url(#g)"/>
      <path d="M-20 360 C 180 360, 260 40, 420 120 S 640 -20, 780 20" fill="none" stroke="url(#streak)" stroke-width="22" filter="url(#glow)" opacity="0.55"/>
      <path d="M-20 360 C 180 360, 260 40, 420 120 S 640 -20, 780 20" fill="none" stroke="url(#streak)" stroke-width="2.5"/>
    </svg>
    <div style="position:relative; white-space: nowrap; font-size: 124px; font-weight: 700; letter-spacing: -0.045em; line-height: 1;
      background: linear-gradient(180deg, #f4fbff 0%, #b9defc 100%); -webkit-background-clip: text; color: transparent;
      filter: drop-shadow(0 6px 24px #0a2a6a88)">Axiom ${major}.${minor}</div>
  </div>

  <div class="t" style="left:472px; top:718px; width:304px; height:250px; justify-content:center; gap: 14px">
    <img src="${icon}" style="width: 76px; height: 76px; border-radius: 18px; box-shadow: 0 12px 30px #00000080">
    <div style="text-align:center">
      <div style="font-size: 34px; font-weight: 600; color: #5aaee6; letter-spacing: -0.02em">Axiom ${VERSION}</div>
      <div style="font-size: 22px; color: #a3a3a3; margin-top: 2px">${MONTH}</div>
    </div>
  </div>
  <div class="t top" style="left:792px; top:718px; width:304px; height:250px">
    <div class="cap">Endless practice</div>
    <div class="crop" style="position:absolute; width: 264px; left: 50%; transform: translateX(-50%); top: 78px"><img src="${img("practice")}"></div>
  </div>

  <!-- Right: the store, the handheld. -->
  <!-- Its caption sits at the foot: What's new puts its close button over this tile's top corner. -->
  <div class="t blue bottom" style="left:1112px; top:0; width:456px; height:620px">
    <div class="crop" style="position:absolute; width: 760px; left: 34px; top: 34px"><img src="${img("store")}"></div>
    <div class="cap" style="position:relative">Add-ons, when you want them</div>
  </div>
  <div class="t top" style="left:1112px; top:636px; width:456px; height:332px">
    <div class="cap">Your TI-Nspire on a cable</div>
    <div class="crop" style="position:absolute; width: 360px; left: 50%; transform: translateX(-50%); top: 82px"><img src="${img("handheld")}"></div>
  </div>
</div></body></html>`;

const out = await browser.newPage({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1.5 });
await out.goto(`${URL}/privacy`, { waitUntil: "domcontentloaded" });
await out.setContent(html, { waitUntil: "load" });
await out.evaluate(() => document.fonts.ready);
await out.waitForTimeout(500);
await out.screenshot({ path: OUT, omitBackground: true });
console.log(`wrote ${OUT}`);
await browser.close();
