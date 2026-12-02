// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Handheld Extended's store screenshots, from the app itself with a simulated
 * calculator on the cable (features/cas/link/sim.ts): `npm run dev`, then
 * `node scripts/shots-handheld.mjs`. Writes features/cas/addons/handheld-extended/
 * screenshots/1.png, 2.png …, in the order the store shows them.
 */
import { chromium } from "playwright";
import { copyFileSync, mkdirSync } from "node:fs";

const OUT = "features/cas/addons/handheld-extended/screenshots";
const TMP = "/tmp/axiom-handheld-shots";
const URL = process.env.AXIOM_DEV_URL ?? "http://localhost:5173";
mkdirSync(TMP, { recursive: true });

const browser = await chromium.launch();
// No service worker: one that updates reloads the page, and the panel with it.
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, serviceWorkers: "block" });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

await page.goto(`${URL}/?simcalc`, { waitUntil: "domcontentloaded" });
await page.evaluate(() => localStorage.setItem("axiom.addons", JSON.stringify(["handheld-extended"])));
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForFunction(() => !document.getElementById("boot"), null, { timeout: 30_000 });

await page.locator('button[aria-label="Add-ons"]').first().click();
await page.locator('[role="menuitem"]:has-text("Handheld Extended")').first().click();
await page.locator('button:has-text("Connect handheld")').first().click();
const panel = page.getByRole("complementary", { name: "Handheld Extended" });
await panel.getByText("Examples").waitFor({ timeout: 20_000 });

/** The panel alone, at 800 px wide: a store card, not a whole desktop. */
// Into /tmp: a new file under screenshots/ makes Vite reload the page (the store globs it).
const shot = async (n, name) => {
  await panel.screenshot({ path: `${TMP}/${n}.png`, scale: "css" });
  console.log(`${n}.png  ${name}`);
};

// 1. The live screen, its speed, and what it can do with it.
await panel.getByRole("tab", { name: "Screen" }).click();
await page.waitForTimeout(2500);
await shot(1, "its screen, live");

// 2. The files, with a look inside one.
await panel.getByRole("tab", { name: "Files" }).click();
await page.waitForTimeout(1200);
await panel.getByText("Examples").dblclick();
await page.waitForTimeout(800);
await panel.locator('[role="option"]').first().hover();
await panel.getByRole("button", { name: /Look inside/ }).first().click();
await page.waitForTimeout(1200);
await page.getByRole("dialog", { name: "Look inside" }).screenshot({ path: `${TMP}/2.png`, scale: "css" });
console.log("2.png  a look inside before opening");
await page.getByRole("dialog", { name: "Look inside" }).getByRole("button", { name: "Close", exact: true }).click();
await panel.locator('[role="option"]').first().click();
await page.waitForTimeout(400);
await shot(3, "several at a time");

// 4. The two copies, and which is newer.
await panel.getByRole("tab", { name: "Sync" }).click();
await page.waitForTimeout(1500);
await shot(4, "kept in step");

// 5. Backup, room, duplicates and the link.
await panel.getByRole("tab", { name: "Tools" }).click();
await panel.getByRole("button", { name: /Look for copies/ }).click();
await page.waitForTimeout(3500);
await shot(5, "backup, storage and diagnostics");

if (errors.length) console.error("errors:", errors.slice(0, 5));
await browser.close();
mkdirSync(OUT, { recursive: true });
for (let n = 1; n <= 5; n++) copyFileSync(`${TMP}/${n}.png`, `${OUT}/${n}.png`);
console.log(`wrote ${OUT}/1.png … 5.png`);
