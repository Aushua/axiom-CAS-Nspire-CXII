// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import type { App, Screen } from "e2e";

/** A new Lists & Spreadsheet document, A1 selected. */
async function openLists(app: App, screen: Screen) {
  await app.open("/");
  await screen.getByRole("button", "New Lists & Spreadsheet document").tap();
  await screen.getByRole("status").filter({ hasText: "Lists & Spreadsheet" }).waitFor();
  return screen.getByRole("application", "CAS calculator");
}

/** Each key in turn: a character, or a key's name in braces ({Enter}). */
async function keys(calculator: ReturnType<Screen["getByRole"]>, text: string) {
  for (const k of text.match(/\{[^}]+\}|./gsu) ?? []) await calculator.press(k.startsWith("{") ? k.slice(1, -1) : k);
}

/** Lines typed on a Calculator page added after the spreadsheet, each waited for until its result is read out. */
async function calculatorLines(screen: Screen, calculator: ReturnType<Screen["getByRole"]>, lines: [line: string, result: string][]) {
  await calculator.press("Control+i");
  await screen.getByRole("menuitem", /Add Calculator$/).tap();
  await screen.getByRole("status").filter({ hasText: "Calculator" }).waitFor();
  for (const [line, result] of lines) {
    await keys(calculator, `${line}{Enter}`);
    await screen.getByRole("status").filter({ hasText: `Result: ${result}` }).waitFor();
  }
}

// Linked cells and Data Capture, as the handheld has them (each checked on a real CX II CAS).
describe("lists & spreadsheet variables", () => {
  test("var ▸ Store Var links a cell to a variable that follows a Calculator store", async ({ app, screen }) => {
    const calculator = await openLists(app, screen);
    await keys(calculator, "5{Enter}{ArrowUp}");
    await screen.getByRole("group", "Keypad").getByRole("button", /^variables/).tap();
    await screen.getByRole("menuitem", /Store Var$/).tap();
    await keys(calculator, "h{Enter}");
    await calculatorLines(screen, calculator, [["h*2", "10"], ["7->h", "7"]]);

    await calculator.press("Control+ArrowLeft");
    await keys(calculator, "{ArrowUp}");

    await expect(screen.getByLabel("Cell A1")).toContainText(/h:=\s*7\b/);
  });

  test("Data ▸ Data Capture ▸ Automatic adds the variable's value each time it changes", async ({ app, screen }) => {
    const calculator = await openLists(app, screen);
    // Name the column, so the Calculator can read what it captured.
    await keys(calculator, "{ArrowUp}{ArrowUp}cap{Enter}");
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Data$/).tap();
    await screen.getByRole("menuitem", /Data Capture$/).tap();
    await screen.getByRole("menuitem", /Automatic$/).tap();
    await keys(calculator, "a{Enter}");
    await calculatorLines(screen, calculator, [["4->a", "4"], ["5->a", "5"], ["5->a", "5"], ["6->a", "6"]]);
    // Back on the spreadsheet, the last value is the third (A3), then the Calculator reads the column.
    await calculator.press("Control+ArrowLeft");
    await keys(calculator, "{ArrowDown}{ArrowDown}");
    await screen.getByLabel("Cell A3").filter({ hasText: "6" }).waitFor();
    await calculator.press("Control+ArrowRight");

    await keys(calculator, "cap{Enter}");

    // The same value stored twice is taken once.
    await expect(screen.getByRole("status")).toHaveText("cap. Result: {4,5,6}");
  });

  test("ctrl . captures into a Manual column from another page, whether or not the value changed", async ({ app, screen }) => {
    const calculator = await openLists(app, screen);
    await keys(calculator, "{ArrowUp}{ArrowUp}cap{Enter}");
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Data$/).tap();
    await screen.getByRole("menuitem", /Data Capture$/).tap();
    await screen.getByRole("menuitem", /Manual$/).tap();
    await keys(calculator, "h{Enter}");
    await calculatorLines(screen, calculator, [["12->h", "12"]]);
    await calculator.press("Control+.");
    await calculator.press("Control+.");
    await calculator.press("Control+ArrowLeft");
    await keys(calculator, "{ArrowDown}");
    await screen.getByLabel("Cell A2").filter({ hasText: "12" }).waitFor();
    await calculator.press("Control+ArrowRight");

    await keys(calculator, "cap{Enter}");

    await expect(screen.getByRole("status")).toHaveText("cap. Result: {12,12}");
  });
});

/** Text pasted with Ctrl+V into the calculator, as the browser delivers it from the system clipboard. */
function pasteText(text: string) {
  const data = new DataTransfer();
  data.setData("text/plain", text);
  document.querySelector("[role=application]")!.dispatchEvent(new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }));
}

// Pasting from outside Axiom, as TI's software takes a column copied from a spreadsheet.
describe("lists & spreadsheet paste", () => {
  test("a column copied from a spreadsheet pastes one value a cell, down the column", async ({ app, screen, browser }) => {
    const calculator = await openLists(app, screen);
    await keys(calculator, "{ArrowUp}{ArrowUp}nums{Enter}{ArrowDown}");

    await browser.evaluate(pasteText, "1\r\n2\r\n3\r\n4\r\n5\r\n6\r\n7\r\n");
    await screen.getByLabel("Cell A1").filter({ hasText: "1" }).waitFor();
    await calculatorLines(screen, calculator, [["nums", "{1,2,3,4,5,6,7}"]]);

    await expect(screen.getByRole("status")).toHaveText("nums. Result: {1,2,3,4,5,6,7}");
  });
});

// Undo puts the sheet back and the problem's lists with it (checked on a real CX II CAS).
describe("lists & spreadsheet undo", () => {
  test("Ctrl+Z after a paste over a block gives the Calculator the old list again", async ({ app, screen, browser }) => {
    const calculator = await openLists(app, screen);
    await keys(calculator, "{ArrowUp}{ArrowUp}xs{Enter}{ArrowDown}4{Enter}6{Enter}7{Enter}{ArrowUp}{ArrowUp}{ArrowUp}{Shift+ArrowDown}{Shift+ArrowDown}");
    await browser.evaluate(pasteText, "80\r\n90\r\n95\r\n99\r\n");
    await calculatorLines(screen, calculator, [["xs", "{80,90,95,99}"]]);
    await calculator.press("Control+ArrowLeft");

    await calculator.press("Control+z");
    await screen.getByLabel("Cell A1").filter({ hasText: "4" }).waitFor();
    await calculator.press("Control+ArrowRight");
    await keys(calculator, "xs+0{Enter}");

    await expect(screen.getByRole("status")).toHaveText("xs+0. Result: {4,6,7}");
  });

  test("Ctrl+Y after undoing an entry puts the value back in the list", async ({ app, screen }) => {
    const calculator = await openLists(app, screen);
    await keys(calculator, "{ArrowUp}{ArrowUp}xs{Enter}{ArrowDown}4{Enter}6{Enter}{Control+z}");
    await screen.getByLabel("Cell A2").filter({ hasNotText: "6" }).waitFor();
    await calculator.press("Control+y");

    await calculatorLines(screen, calculator, [["xs", "{4,6}"]]);

    await expect(screen.getByRole("status")).toHaveText("xs. Result: {4,6}");
  });

  test("undoing a column's name takes the variable away and leaves the Calculator's own value of that name as it was", async ({ app, screen }) => {
    const calculator = await openLists(app, screen);
    await calculatorLines(screen, calculator, [["ys:=12", "12"]]);
    await calculator.press("Control+ArrowLeft");
    await keys(calculator, "3{Enter}{ArrowUp}{ArrowUp}{ArrowUp}xs{Enter}{ArrowUp}{ArrowUp}{ArrowRight}");
    await keys(calculator, "ys{Enter}");
    await screen.getByLabel("Cell B").filter({ hasNotText: "ys" }).waitFor();

    await calculator.press("Control+z");
    await calculator.press("Control+z");
    await calculator.press("Control+ArrowRight");
    await keys(calculator, "xs-ys{Enter}");

    await expect(screen.getByRole("status")).toHaveText("xs-ys. Result: xs-12");
  });
});

/** Each spreadsheet cell's fill and text colour, found by the value it shows, read from the page. */
function coloursOf(values: string[]) {
  const cells = [...document.querySelectorAll<HTMLElement>("[role=application] div")].filter((d) => d.style.width && d.style.height);
  return values.map((v) => {
    const cell = cells.find((d) => d.textContent === v);
    return cell ? [getComputedStyle(cell).backgroundColor, getComputedStyle(cell).color] : null;
  });
}

// Color ▸ Fill Color and Text Color, as the handheld has them (checked on a real CX II CAS).
describe("lists & spreadsheet colours", () => {
  test("a picked column's Fill Color colours the whole column, its typed cells and the ones still empty", async ({ app, screen, browser }) => {
    const calculator = await openLists(app, screen);
    await keys(calculator, "71{Enter}82{Enter}");
    await calculator.press("Control+m");
    await screen.getByRole("menuitem", /Actions$/).tap();
    await screen.getByRole("menuitem", /Select$/).tap();
    await screen.getByRole("menuitem", /Select Column$/).tap();
    await calculator.press("Shift+F10");
    await screen.getByRole("menuitem", /Color$/).tap();
    await screen.getByRole("menuitem", /Fill Color$/).tap();

    await screen.getByRole("menuitem", /Orange$/).tap();
    await calculator.press("Escape");
    await keys(calculator, "{ArrowDown}{ArrowDown}93{Enter}");

    await expect.poll(() => browser.evaluate(coloursOf, ["71", "82", "93"]).then((c) => c.map((x) => x?.[0]))).toEqual(["rgb(255, 153, 51)", "rgb(255, 153, 51)", "rgb(255, 153, 51)"]);
  });

  test("Text Color offers the fifteen swatches and no None, and a column's name cell can't be coloured", async ({ app, screen }) => {
    const calculator = await openLists(app, screen);
    await calculator.press("Shift+F10");
    await screen.getByRole("menuitem", /Color$/).tap();
    await screen.getByRole("menuitem", /Text Color$/).tap();
    const nones = await screen.getByRole("menuitem", /None$/).count();
    const blacks = await screen.getByRole("menuitem", /Black$/).count();
    await calculator.press("Escape");
    await calculator.press("Escape");
    await calculator.press("Escape");
    await keys(calculator, "{ArrowUp}{ArrowUp}");

    await calculator.press("Shift+F10");
    await screen.getByRole("menuitem", /Color$/).tap();

    expect([nones, blacks]).toEqual([0, 1]);
    await expect(screen.getByRole("menuitem", /Fill Color$/)).toHaveAttribute("aria-disabled", "true");
    await expect(screen.getByRole("menuitem", /Text Color$/)).toHaveAttribute("aria-disabled", "true");
  });
});
