// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The add-on store's banners, drawn as HTML and photographed: writes
 * features/cas/addons/<id>/banner.png for each add-on below. Run it again after
 * changing one: `node scripts/make-banners.mjs [id …]`. The PNGs are
 * committed, so builds don't need a browser.
 *
 * Each is a still life from the calculator's own world (its screen, menus,
 * keys, paper) under one lamp in the add-on's colour, on the app's dark
 * surface. The art keeps to the right: the store lays the name, tagline and
 * Open button over the bottom left, and anchors the picture right, so a
 * narrow slide crops the empty side first.
 *
 * Uses Playwright (a dev dependency) with its own Chromium
 * (`npx playwright install chromium`).
 */
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";

const W = 900, H = 270; // CSS pixels, photographed at 2x: 1800 × 540
const font = (pkg, file) => `data:font/woff2;base64,${readFileSync(new URL(`../node_modules/@fontsource-variable/${pkg}/files/${file}`, import.meta.url)).toString("base64")}`;

const CSS = `
@font-face { font-family: Stix; src: url(${font("stix-two-text", "stix-two-text-latin-wght-normal.woff2")}); font-weight: 400 700; }
@font-face { font-family: Stix; font-style: italic; src: url(${font("stix-two-text", "stix-two-text-latin-wght-italic.woff2")}); font-weight: 400 700; }
@font-face { font-family: Outfit; src: url(${font("outfit", "outfit-latin-wght-normal.woff2")}); font-weight: 100 900; }
* { box-sizing: border-box; margin: 0; }
body { width: ${W}px; height: ${H}px; overflow: hidden; background: #151515; font-family: Outfit; color: #f0f0f0; position: relative; }
.lamp { position: absolute; inset: 0; background: radial-gradient(ellipse 46% 85% at var(--x, 72%) var(--y, 45%), color-mix(in oklab, var(--hue) 34%, transparent), transparent 70%); }
.dots { position: absolute; inset: 0; background-image: radial-gradient(rgb(255 255 255 / .07) 1px, transparent 1.4px); background-size: 18px 18px;
  mask-image: radial-gradient(ellipse 55% 90% at 72% 45%, #000, transparent 75%); }
.abs { position: absolute; }
.m { font-family: Stix; font-size: 17px; color: #0a0a0a; white-space: nowrap; }
.m i { font-style: italic; }
.frac { display: inline-flex; flex-direction: column; align-items: center; vertical-align: middle; font-size: .9em; line-height: 1.05; margin: 0 2px; }
.frac > :first-child { border-bottom: 1px solid currentColor; padding: 0 2px 1px; }
.frac > :last-child { padding: 1px 2px 0; }
sup { font-size: .68em; }
.shadow { box-shadow: 0 24px 60px -12px rgb(0 0 0 / .75), 0 0 0 1px rgb(0 0 0 / .35); }
/* The handheld's screen: tab bar, then history rows with the answer on the right. */
.screen { background: #fff; border-radius: 7px; overflow: hidden; }
.screen .bar { height: 22px; background: #3d3d3d; display: flex; align-items: end; gap: 3px; padding: 0 8px; }
.screen .tab { background: #c4c4c4; color: #0a0a0a; font-size: 10px; line-height: 14px; padding: 1px 8px; border-radius: 3px 3px 0 0; }
.screen .tab.on { background: #f4f4f4; }
.row { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: 8px 12px; min-height: 40px; }
.row:nth-child(even) { background: #f2f2f2; }
.row.hl { box-shadow: inset 0 0 0 2px var(--hue); border-radius: 6px; }
.row .ans { text-align: right; }
.entry { border-top: 1px solid #cfcfcf; padding: 7px 12px; height: 34px; }
.caret { display: inline-block; width: 1.5px; height: 17px; background: #2c64c8; vertical-align: middle; }
.key { display: inline-grid; place-items: center; min-width: 46px; height: 32px; padding: 0 10px; border-radius: 9px; background: linear-gradient(#3a3a3a, #262626);
  box-shadow: inset 0 1px 0 rgb(255 255 255 / .12), 0 2px 0 #0d0d0d, 0 10px 24px -8px rgb(0 0 0 / .8); font-size: 14px; color: #f0f0f0; }
.paper { background: #fbfaf7; border-radius: 3px; color: #1c1c1c; }
.line { height: 1px; background: #d6d3cc; }
`;

const screen = (rows, { tabs = ["1.1"], entry = "", hl = -1 } = {}) => `
  <div class="bar">${tabs.map((t, i) => `<span class="tab${i === 0 ? " on" : ""}">${t}</span>`).join("")}</div>
  ${rows.map(([q, a], i) => `<div class="row${i === hl ? " hl" : ""}"><span class="m">${q}</span><span class="m ans">${a}</span></div>`).join("")}
  <div class="entry m">${entry}<span class="caret"></span></div>`;
const frac = (a, b) => `<span class="frac"><span>${a}</span><span>${b}</span></span>`;

/** Each add-on: its lamp's colour (and where it stands), and the still life. */
const BANNERS = {
  ai: {
    hue: "#8b7cf6",
    art: `
      <div class="abs screen shadow" style="left:470px; top:28px; width:380px; transform:rotate(-2deg); overflow:visible">
        ${screen([
          [`solve(<i>x</i><sup>2</sup>−5<i>x</i>+6=0,<i>x</i>)`, `<i>x</i>=2 or <i>x</i>=3`],
          [`factor(<i>x</i><sup>2</sup>−5<i>x</i>+6)`, `(<i>x</i>−3)·(<i>x</i>−2)`],
          [`${frac("d", "d<i>x</i>")}(<i>x</i><sup>3</sup>)`, `3·<i>x</i><sup>2</sup>`],
        ], { hl: 0 })}
        <div class="abs" style="left:-8px; top:16px; width:20px; height:20px; border-radius:50%; background:#8b7cf6; color:#fff; font-size:12px; font-weight:600; display:grid; place-items:center">1</div>
      </div>
      <div class="abs shadow" style="left:620px; top:168px; width:250px; padding:12px 14px; border-radius:16px 16px 16px 4px; background:#232323; font-size:13.5px; line-height:1.45; color:#d4d4d4">
        Both roots check out: put <span style="font-family:Stix; font-style:italic">x</span> = 2 back in and the left side is 0.
        <span style="display:inline-grid; place-items:center; width:16px; height:16px; border-radius:50%; background:#8b7cf6; color:#fff; font-size:10px; font-weight:600; vertical-align:1px">1</span>
      </div>`,
  },
  practice: {
    hue: "#34d399",
    art: `
      <div class="abs shadow" style="left:500px; top:44px; width:280px; height:150px; border-radius:3px; background:#8f8c86; transform:rotate(7deg)"></div>
      <div class="abs shadow" style="left:490px; top:36px; width:280px; height:155px; border-radius:3px; background:#c9c6bf; transform:rotate(2.5deg)"></div>
      <div class="abs paper shadow" style="left:480px; top:28px; width:280px; padding:16px 18px; transform:rotate(-2deg)">
        <div style="font-size:12px; color:#6b6b6b">Expand and simplify</div>
        <div class="m" style="font-size:24px; margin:8px 0 14px">(5<i>x</i>+2)<sup>2</sup></div>
        <div style="display:flex; align-items:center; gap:10px; border:1.5px solid #34d399; border-radius:8px; padding:7px 10px; background:#effbf5">
          <span class="m" style="flex:1">25<i>x</i><sup>2</sup>+20<i>x</i>+4</span>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10a873" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5 9.5 18 20 6"/></svg>
        </div>
      </div>
      <div class="abs" style="left:800px; top:70px; display:grid; justify-items:center">
        <div style="font-size:52px; font-weight:600; letter-spacing:-.02em; line-height:1; color:#fff">12</div>
        <div style="font-size:12.5px; color:#a3a3a3; margin-top:4px">in a row</div>
      </div>`,
  },
  formulas: {
    hue: "#f59e0b",
    art: `
      ${[
        [470, 120, -8, "Quadratic formula", `<i>x</i>=${frac(`−<i>b</i>±√<span style="border-top:1px solid; padding:2px 1px 0"><i>b</i><sup>2</sup>−4<i>ac</i></span>`, "2<i>a</i>")}`],
        [560, 26, 3, "Pythagorean identity", `sin<sup>2</sup><i>θ</i>+cos<sup>2</sup><i>θ</i>=1`],
        [690, 120, -3, "Chain rule", `${frac("d<i>y</i>", "d<i>x</i>")}=${frac("d<i>y</i>", "d<i>u</i>")}·${frac("d<i>u</i>", "d<i>x</i>")}`],
        [740, 10, 9, "Area of a circle", `<i>A</i>=π<i>r</i><sup>2</sup>`],
      ].map(([x, y, r, t, f]) => `
        <div class="abs paper shadow" style="left:${x}px; top:${y}px; width:200px; padding:12px 14px 16px; transform:rotate(${r}deg); border-top:3px solid #f59e0b">
          <div style="font-size:11.5px; color:#7a6a55">${t}</div>
          <div class="m" style="font-size:21px; margin-top:8px">${f}</div>
        </div>`).join("")}`,
  },
  keycoach: {
    hue: "#a3e635",
    art: `
      <div class="abs screen shadow" style="left:480px; top:22px; width:250px; font-size:13px; color:#0a0a0a">
        ${["Actions", "Number", "Algebra", "Calculus", "Probability"].map((t, i) => `
          <div style="display:flex; gap:10px; padding:6px 12px; ${i === 2 ? "background:#2c64c8; color:#fff" : ""}"><span style="width:10px">${i + 1}</span><span style="flex:1">${t}</span><span>▸</span></div>`).join("")}
      </div>
      <div class="abs screen shadow" style="left:660px; top:66px; width:200px; font-size:13px; color:#0a0a0a">
        ${["Solve", "Factor", "Expand", "Zeros"].map((t, i) => `
          <div style="display:flex; gap:10px; padding:6px 12px; ${i === 0 ? "background:#2c64c8; color:#fff" : ""}"><span style="width:10px">${i + 1}</span><span>${t}</span></div>`).join("")}
      </div>
      <div class="abs" style="left:490px; top:206px; display:flex; gap:12px; align-items:center">
        <span class="key">menu</span><span style="color:#5c5c5c">›</span><span class="key">3</span><span style="color:#5c5c5c">›</span><span class="key" style="outline:2px solid #a3e635; outline-offset:3px">1</span>
      </div>`,
  },
  worksheet: {
    hue: "#60a5fa",
    art: `
      <div class="abs paper shadow" style="left:640px; top:36px; width:210px; height:290px; transform:rotate(7deg); padding:22px">
        ${Array.from({ length: 9 }, () => `<div class="line" style="margin:14px 0"></div>`).join("")}
      </div>
      <div class="abs paper shadow" style="left:500px; top:20px; width:230px; height:290px; transform:rotate(-3deg); padding:20px 22px">
        <div style="font-size:15px; font-weight:600">Quadratics</div>
        <div style="display:flex; gap:8px; align-items:end; margin:6px 0 14px; font-size:11px; color:#7a7a7a">Name <div class="line" style="flex:1; margin-bottom:3px"></div></div>
        ${[`Solve <i>x</i><sup>2</sup>−5<i>x</i>+6=0`, `Factor 2<i>x</i><sup>2</sup>+7<i>x</i>+3`, `Expand (<i>x</i>+4)<sup>2</sup>`].map((q, i) => `
          <div class="m" style="font-size:14.5px; margin-top:${i ? 16 : 0}px">${i + 1}. ${q}</div>
          <div class="line" style="margin-top:18px"></div>`).join("")}
      </div>`,
  },
  teacher: {
    hue: "#c084fc",
    art: `
      <div class="abs paper shadow" style="left:520px; top:22px; width:280px; height:290px; transform:rotate(2deg); padding:18px 22px">
        <div style="display:flex; justify-content:space-between; align-items:baseline">
          <span style="font-size:15px; font-weight:600">Quiz 4</span>
          <span style="font-family:Stix; font-style:italic; font-size:28px; color:#c2185b; transform:rotate(-6deg)">9/10</span>
        </div>
        ${[`<i>x</i>=2 or <i>x</i>=3`, `(2<i>x</i>+1)(<i>x</i>+3)`, `<i>x</i><sup>2</sup>+8<i>x</i>+16`].map((a, i) => `
          <div style="display:flex; align-items:center; gap:10px; margin-top:${i ? 14 : 10}px">
            <span style="font-size:12px; color:#7a7a7a; width:14px">${i + 1}.</span>
            <span class="m" style="flex:1; font-size:15px">${a}</span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c2185b" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 13 9.5 18.5 20 5"/></svg>
          </div><div class="line" style="margin-top:6px"></div>`).join("")}
      </div>`,
  },
  presenter: {
    hue: "#fb7185",
    x: "68%", y: "40%",
    art: `
      <div class="abs screen shadow" style="left:470px; top:30px; width:420px; transform:perspective(900px) rotateY(-16deg); transform-origin:right center">
        ${screen([
          [`<span style="font-size:1.35em">${frac("d", "d<i>x</i>")}(sin(<i>x</i>)·<i>x</i><sup>2</sup>)</span>`, `<span style="font-size:1.35em"><i>x</i><sup>2</sup>·cos(<i>x</i>)+2·<i>x</i>·sin(<i>x</i>)</span>`],
          [`<span style="font-size:1.35em">∫<sub style="font-size:.6em">0</sub><sup>1</sup><i>x</i><sup>2</sup>d<i>x</i></span>`, `<span style="font-size:1.35em">${frac(1, 3)}</span>`],
        ], { tabs: ["1.1", "1.2"] })}
      </div>`,
  },
  snapshot: {
    hue: "#38bdf8",
    art: `
      <div class="abs shadow" style="left:500px; top:24px; width:330px; padding:12px 12px 16px; border-radius:14px; background:linear-gradient(160deg, #2a2a2a, #1d1d1d); transform:rotate(-3deg)">
        <div class="screen">${screen([
          [`<i>f</i>(<i>x</i>):=<i>x</i><sup>3</sup>−3<i>x</i>`, `Done`],
          [`zeros(<i>f</i>(<i>x</i>),<i>x</i>)`, `{−√3,0,√3}`],
        ])}</div>
        <div style="display:flex; justify-content:space-between; margin-top:10px; font-size:11.5px; color:#a3a3a3"><span>Scratchpad</span><span>1.1</span></div>
      </div>
      ${[[480, 10, "0 0"], [850, 10, "1 0"], [480, 232, "0 1"], [850, 232, "1 1"]].map(([x, y, c]) => {
        const [cx, cy] = c.split(" ").map(Number);
        return `<div class="abs" style="left:${x - cx * 28}px; top:${y - cy * 28}px; width:28px; height:28px; border:solid #38bdf8; border-width:${cy ? 0 : 3}px ${cx ? 3 : 0}px ${cy ? 3 : 0}px ${cx ? 0 : 3}px; border-radius:${!cx && !cy ? "8px 0 0 0" : cx && !cy ? "0 8px 0 0" : !cx ? "0 0 0 8px" : "0 0 8px 0"}"></div>`;
      }).join("")}`,
  },
  "read-aloud": {
    hue: "#2dd4bf",
    art: `
      <div class="abs screen shadow" style="left:470px; top:30px; width:330px">
        ${screen([[`∫<sub style="font-size:.6em">0</sub><sup style="font-size:.6em">1</sup><i>x</i><sup>2</sup>d<i>x</i>`, frac(1, 3)], [`√<span style="border-top:1px solid; padding:2px 1px 0">16</span>`, `4`]], { hl: 0 })}
      </div>
            <div class="abs" style="left:560px; top:196px; display:flex; gap:4px; align-items:center; height:44px">
        ${[10, 20, 32, 18, 40, 26, 14, 34, 22, 12, 28, 38, 16, 24, 10, 30, 20, 8].map((h, i) => `<span style="width:5px; height:${h}px; border-radius:3px; background:${i < 11 ? "#2dd4bf" : "#3a3a3a"}"></span>`).join("")}
      </div>
      <div class="abs" style="left:740px; top:196px; width:150px; font-size:13px; line-height:1.4; color:#a3a3a3">“the integral from 0 to 1 of <span style="color:#f0f0f0">x squared</span>…”</div>`,
  },
  "handheld-extended": {
    hue: "#22d3ee",
    x: "66%",
    art: `
      <div class="abs shadow" style="left:780px; top:26px; width:110px; height:250px; border-radius:18px 18px 26px 26px; background:linear-gradient(#2d2d2d, #1e1e1e); padding:10px; transform:rotate(6deg)">
        <div class="screen" style="height:76px; border-radius:4px">
          <div class="bar" style="height:10px"></div>
          <div class="m" style="font-size:9px; padding:5px 6px">solve(<i>x</i><sup>2</sup>=4,<i>x</i>)</div>
          <div class="m" style="font-size:9px; padding:0 6px; text-align:right">x=−2 or x=2</div>
        </div>
        <div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:5px; margin-top:12px">
          ${Array.from({ length: 20 }, (_, i) => `<span style="height:10px; border-radius:3px; background:${i === 5 || i === 6 ? "#4a4a4a" : "#3a3a3a"}"></span>`).join("")}
        </div>
      </div>
      <svg class="abs" style="left:560px; top:0" width="300" height="270" viewBox="0 0 300 270" fill="none">
        <path d="M262 20 C 262 -20, 140 10, 120 70 S 40 150, 60 220" stroke="#2b2b2b" stroke-width="7" stroke-linecap="round"/>
        <path d="M262 20 C 262 -20, 140 10, 120 70 S 40 150, 60 220" stroke="#22d3ee" stroke-width="2" stroke-linecap="round" stroke-dasharray="2 14" opacity=".9"/>
      </svg>
      <div class="abs shadow" style="left:470px; top:120px; width:250px; border-radius:10px; background:#1f1f1f; border:1px solid #2e2e2e; padding:8px; font-size:12.5px">
        ${[["Quadratics.tns", "12 KB", true], ["Calculus revision.tns", "48 KB"], ["Statistics.tns", "31 KB"]].map(([n, s, on]) => `
          <div style="display:flex; gap:10px; padding:6px 8px; border-radius:6px; ${on ? "background:rgb(34 211 238 / .14); color:#fff" : "color:#c4c4c4"}"><span style="flex:1">${n}</span><span style="color:#8a8a8a">${s}</span></div>`).join("")}
      </div>`,
  },
};

const only = process.argv.slice(2);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
for (const [id, b] of Object.entries(BANNERS)) {
  if (only.length && !only.includes(id)) continue;
  await page.setContent(`<style>${CSS}</style><body style="--hue:${b.hue}; --x:${b.x ?? "72%"}; --y:${b.y ?? "45%"}"><div class="lamp"></div><div class="dots"></div>${b.art}</body>`);
  await page.evaluate(() => document.fonts.ready);
  writeFileSync(new URL(`../features/cas/addons/${id}/banner.png`, import.meta.url), await page.screenshot());
  console.log(`features/cas/addons/${id}/banner.png`);
}
await browser.close();
