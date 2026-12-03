// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import { openCalculator, openGraphs } from "./helpers";

// The shell: adding a page, moving between pages, and the first thing a
// Graphs page does with the engine (plot a function).
describe("pages", () => {
  test("adds a Graphs page from the page menu", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");

    await calculator.press("Control+i");
    await screen.getByRole("menuitem", "2 Add Graphs").tap();

    await expect(screen.getByRole("status")).toContainText("Page 1.2, Graphs");
    await expect(screen.getByRole("button", /^Page 1\./)).toHaveCount(2);
  });

  test("returns to the first page from its tab", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");
    await calculator.press("Control+i");
    await screen.getByRole("menuitem", "2 Add Graphs").tap();
    await screen.getByRole("button", "Page 1.2").waitFor();

    await screen.getByRole("button", "Page 1.1").tap();

    await expect(screen.getByRole("status")).toContainText("Page 1.1, Calculator");
  });

  test("plots a function entered on a Graphs page", async ({ app, screen }) => {
    await openGraphs(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");

    await calculator.press("x");
    await calculator.press("^");
    await calculator.press("2");
    await calculator.press("Enter");

    await expect(screen.getByRole("status")).toHaveText("Plotted f1(x)=x^(2)");
    await expect(screen.getByRole("img", /^Graph of f1\(x\)=x\^\(2\)/)).toBeVisible();
  });
});
