// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import { openCalculator } from "./helpers";

// Document Settings reach the engine: Display Digits is the number format the
// answer is written to, not a display-only preference.
describe("settings", () => {
  test("shows 1/3 to twelve digits after Display Digits is Float12", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");
    await calculator.press("Control+k");
    await screen.getByRole("menuitem", "7 Settings").tap();
    await screen.getByRole("menuitem", /^1 Document Settings/).tap();
    const settings = screen.getByRole("dialog", "Document Settings");
    await settings.getByRole("button", "Float6").tap();
    await screen.getByRole("listbox", "Display Digits").getByRole("option", "Float12").tap();
    await settings.getByRole("button", "OK").tap();

    await calculator.press("1");
    await calculator.press("/");
    await calculator.press("3");
    await calculator.press("Control+Enter");

    await expect(screen.getByRole("status")).toHaveText("1/3. Result: 0.333333333333");
  });
});
