// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import { openCalculator } from "./helpers";

// What only the browser can prove: a key goes through the shell, the Giac
// worker evaluates it and the screen shows what the handheld would. `npm test`
// runs no Giac, so these are the answers' own tests.
describe("calculator", () => {
  test("evaluates 2 + 2 from the keypad", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const keys = screen.getByRole("group", "Keypad");

    await keys.getByRole("button", "2").tap();
    await keys.getByRole("button", /^plus/).tap();
    await keys.getByRole("button", "2").tap();
    await keys.getByRole("button", /^enter/).tap();

    await expect(screen.getByRole("status")).toHaveText("2+2. Result: 4");
  });

  test("evaluates 7 × 6 from the computer keyboard", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");

    await calculator.press("7");
    await calculator.press("*");
    await calculator.press("6");
    await calculator.press("Enter");

    await expect(screen.getByRole("status")).toHaveText("7*6. Result: 42");
  });

  test("keeps 1/3 exact on enter", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");

    await calculator.press("1");
    await calculator.press("/");
    await calculator.press("3");
    await calculator.press("Enter");

    await expect(screen.getByRole("status")).toHaveText("1/3. Result: 1/3");
  });

  test("shows 1/3 as a six-digit decimal on ctrl+enter", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const calculator = screen.getByRole("application", "CAS calculator");

    await calculator.press("1");
    await calculator.press("/");
    await calculator.press("3");
    await calculator.press("Control+Enter");

    await expect(screen.getByRole("status")).toHaveText("1/3. Result: 0.333333");
  });

  test("deletes one character with del", async ({ app, screen }) => {
    await openCalculator(app, screen);
    const keys = screen.getByRole("group", "Keypad");

    await keys.getByRole("button", "1").tap();
    await keys.getByRole("button", "2").tap();
    await keys.getByRole("button", "3").tap();
    await keys.getByRole("button", /^delete/).tap();
    await keys.getByRole("button", /^enter/).tap();

    await expect(screen.getByRole("status")).toHaveText("12. Result: 12");
  });

  test("opens the Calculator menu on the menu key", async ({ app, screen }) => {
    await openCalculator(app, screen);

    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();

    await expect(screen.getByRole("menu").getByRole("menuitem")).toHaveText([
      "1 Actions",
      "2 Number",
      "3 Algebra",
      "4 Calculus",
      "5 Probability",
      "6 Statistics",
      "7 Matrix & Vector",
      "8 Finance",
      "9 Functions & Programs",
    ]);
  });
});
