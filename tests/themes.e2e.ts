// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect, type App, type Browser, type Screen } from "e2e";

const PHONE = { width: 390, height: 844 };
const ADDONS = ["practice", "formulas", "keycoach", "worksheet", "teacher", "lessons", "snapshot", "read-aloud"];

/** How far the page can scroll sideways. */
const over = () => document.documentElement.scrollWidth - innerWidth;

/** The page in a theme, at a phone's width unless `size` says otherwise, with these add-ons installed. */
async function openIn(app: App, screen: Screen, browser: Browser, theme: string, addons: string[] = [], size = PHONE) {
  await browser.setViewport(size);
  await app.open("/");
  await browser.evaluate(
    ([t, a]: [string, string[]]) => {
      localStorage.setItem("axiom.theme", JSON.stringify(t));
      localStorage.setItem("axiom.addons", JSON.stringify(a));
      localStorage.setItem("axiom.keypadAsked", "true");
    },
    [theme, addons] as [string, string[]],
  );
  await app.open("/");
  await screen.getByRole("button", "New Calculator document").waitFor();
}

// Every theme's own controls (screen/layouts.tsx) at the width where its bar, dock or toolbar gives way.
describe("themes on a phone", () => {
  for (const theme of ["studio", "graphite", "paper", "desk", "dock", "deck", "split"])
    test(`opens Settings in ${theme}`, async ({ app, screen, browser }) => {
      await openIn(app, screen, browser, theme);

      await screen.getByRole("button", "Settings").tap();

      await expect(screen.getByRole("dialog", "Settings")).toBeVisible();
    });

  test("opens the add-on store in Paper", async ({ app, screen, browser }) => {
    await openIn(app, screen, browser, "paper", ["practice"]);

    await screen.getByRole("button", "Browse add-ons").tap();

    await expect(screen.getByRole("dialog", "Add-ons")).toBeVisible();
  });

  test("keeps the header on the page however many add-ons there are", async ({ app, screen, browser }) => {
    await openIn(app, screen, browser, "studio", ADDONS);
    await screen.getByRole("button", "Read Aloud").waitFor();

    expect(await browser.evaluate(over)).toBeLessThanOrEqual(0);
    await expect(screen.getByRole("button", "More")).toBeInViewport();
  });
});

describe("themes on a computer", () => {
  test("Paper keeps the page it hasn't pulled out from making the window scroll sideways", async ({ app, screen, browser }) => {
    await openIn(app, screen, browser, "paper", ["practice"], { width: 1100, height: 700 });
    await screen.getByRole("button", "Practice").waitFor();

    expect(await browser.evaluate(over)).toBeLessThanOrEqual(0);
  });
});
