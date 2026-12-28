// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import type { App, Screen } from "e2e";
import { readFileSync } from "node:fs";
import { decodeTns } from "../features/cas/tns/decode";
import { installAssistant, openCalculator, type Tools } from "./helpers";

/** Lists defined on the Calculator page, then a Data & Statistics page added after it. */
async function dataPage(app: App, screen: Screen, lines: string[]) {
  await openCalculator(app, screen);
  const calculator = screen.getByRole("application", "CAS calculator");
  for (const line of lines) {
    for (const k of line) await calculator.press(k);
    await calculator.press("Enter");
  }
  await calculator.press("Control+i");
  await screen.getByRole("menuitem", /Add Data & Statistics$/).tap();
  await screen.getByRole("status").filter({ hasText: "Data & Statistics" }).waitFor();
  return calculator;
}

/** menu ▸ Plot Properties ▸ Add X (or Y) Variable ▸ a list. */
async function addVariable(screen: Screen, axis: "X" | "Y", list: string) {
  await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
  await screen.getByRole("menuitem", /Plot Properties$/).tap();
  await screen.getByRole("menuitem", new RegExp(`Add ${axis} Variable$`)).tap();
  await screen.getByRole("menuitem", new RegExp(`${list}$`)).tap();
}

/** A dot plot of -0.1…13.1's point at `from` dragged along to `to`, as the mouse does it. */
function dragPoint([from, to]: number[]) {
  const plot = document.querySelector<HTMLCanvasElement>("canvas[role=img]")!;
  const box = plot.getBoundingClientRect();
  const at = (v: number) => box.left + ((v + 0.1) / 13.2) * box.width;
  const y = box.bottom - box.height * 0.055;
  const send = (type: string, x: number, buttons: number) =>
    plot.dispatchEvent(new PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, button: 0, buttons, bubbles: true, cancelable: true }));
  plot.setPointerCapture = () => undefined;
  send("pointerdown", at(from!), 1);
  for (let i = 1; i <= 5; i++) send("pointermove", at(from! + ((to! - from!) * i) / 5), 1);
  return new Promise<void>((done) => setTimeout(() => (send("pointerup", at(to!), 0), done()), 100));
}

/** A line worked out on the Calculator page, waited for until its result is read out. */
async function expectList(screen: Screen, calculator: ReturnType<Screen["getByRole"]>, line: string, result: RegExp) {
  for (const k of line) await calculator.press(k);
  await calculator.press("Enter");
  await screen.getByRole("status").filter({ hasText: result }).waitFor();
}

// What the handheld offers for each kind of data, and the window it fits (each checked on a real CX II CAS).
describe("data & statistics", () => {
  test("a dot plot's Window Settings asks only for its own axis, a tenth of the range either side", async ({ app, screen }) => {
    await dataPage(app, screen, ["xs:={1,2,4,7,8,8,9,12}"]);
    await addVariable(screen, "X", "xs");
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Window\/Zoom$/).tap();

    await screen.getByRole("menuitem", /Window Settings\.\.\.$/).tap();

    const dialog = screen.getByRole("dialog", /Window Settings/);
    await expect(dialog).toContainText("XMin");
    await expect(dialog).not.toContainText("YMin");
    await expect(dialog).toContainText("XMax");
    await expect(dialog.getByRole("button", "-0.1")).toHaveCount(1);
    await expect(dialog.getByRole("button", "13.1")).toHaveCount(1);
  });

  test("numbers against a list of categories are split by it: Box Plot is offered, Add X Variable isn't", async ({ app, screen }) => {
    await dataPage(app, screen, ["xs:={1,2,4,7,8,8,9,12}", 'cs:={"a","b","a","c","b","a","a","c"}']);
    await addVariable(screen, "X", "cs");
    await addVariable(screen, "Y", "xs");
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();

    await screen.getByRole("menuitem", /Plot Type$/).tap();

    await expect(screen.getByRole("menuitem", /Box Plot$/)).not.toHaveAttribute("aria-disabled", "true");
    await expect(screen.getByRole("menuitem", /Scatter Plot$/)).toHaveAttribute("aria-disabled", "true");
  });

  test("a histogram given a list of categories on the other axis stays a histogram, a band for each category", async ({ app, screen }) => {
    await dataPage(app, screen, ["hs:={1,2,2,3,3,3,4,4,5,7}", 'gs:={"a","b","a","b","a","b","a","b","a","b"}']);
    await addVariable(screen, "X", "hs");
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Plot Type$/).tap();
    await screen.getByRole("menuitem", /Histogram$/).tap();

    await addVariable(screen, "Y", "gs");
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Window\/Zoom$/).tap();
    await screen.getByRole("menuitem", /Window Settings\.\.\.$/).tap();

    const dialog = screen.getByRole("dialog", /Window Settings/);
    await expect(screen.getByRole("img", /histogram of hs, split by gs/)).toHaveCount(1);
    await expect(dialog).toContainText("YMax");
    await expect(dialog.getByRole("button", "0.5")).toHaveCount(1);
    await expect(dialog.getByRole("button", "9.5")).toHaveCount(1);
    await expect(dialog.getByRole("button", "2.3")).toHaveCount(1);
  });

  test("a page with lists but no variable scatters the first list's values under its caption", async ({ app, screen }) => {
    await dataPage(app, screen, ['cs:={"a","b","a","c","b","a","a","c"}']);

    await screen.getByRole("group", "Keypad").getByRole("button", /^ctrl/).tap();
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();

    await expect(screen.getByRole("menuitem", /Add X Variable with Summary List$/)).toHaveCount(1);
    await expect(screen.getByRole("menuitem", /Set Caption$/)).toHaveCount(1);
  });

  test("a right-click on the x-axis's list opens that variable's menu, not the plot's", async ({ app, screen }) => {
    await dataPage(app, screen, ["xs:={1,2,4,7,8,8,9,12}"]);
    await addVariable(screen, "X", "xs");

    await screen.getByRole("button", /^x variable xs/).secondaryTap();

    await expect(screen.getByRole("menuitem", /Force Categorical X$/)).toHaveCount(1);
    await expect(screen.getByRole("menuitem", /Remove X Variable$/)).toHaveCount(1);
    await expect(screen.getByRole("menuitem", /Box Plot$/)).toHaveCount(0);
  });

  test("lists worked out on the Calculator are offered to plot, and go into the .tns with the axes they're drawn on", async ({ app, screen, browser }) => {
    await dataPage(app, screen, ["la:=seq(n,n,1,5)", "lb:=la*1.5", 'cs:={"a","b","a","b","a"}']);
    await addVariable(screen, "X", "lb");
    await addVariable(screen, "Y", "cs");
    await screen.getByRole("group", "Keypad").getByRole("button", /^doc/).tap();
    await screen.getByRole("menuitem", /File$/).tap();

    const file = await browser.waitForDownload(() => screen.getByRole("menuitem", /Download \.tns/).tap());

    const problem = decodeTns(new Uint8Array(readFileSync(file.absolutePath))).xml.get("Problem1.xml") ?? "";
    expect(problem).toContain("<n>lb</n><v>{1.5,3.,4.5,6.,7.5}</v>");
    expect(problem).toContain('role="PrimaryNumeric">lb<');
    expect(problem).toContain('role="SplitNominal">cs<');
    expect(problem).toMatch(/horizontal"><dg:WorldMin>(9\.0+|8\.9+)E-00001<\/dg:WorldMin><dg:WorldMax>8\.10+E\+00000</);
  });

  test("Ctrl+Z takes back the plot type, then the variable, a change at a time", async ({ app, screen }) => {
    const calculator = await dataPage(app, screen, ["xs:={1,2,4,7,8,8,9,12}"]);
    await addVariable(screen, "X", "xs");
    await screen.getByRole("img", /dot plot of xs/i).waitFor();
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Plot Type$/).tap();
    await screen.getByRole("menuitem", /Histogram$/).tap();
    await screen.getByRole("img", /histogram of xs/i).waitFor();

    await calculator.press("Control+z");
    await screen.getByRole("img", /dot plot of xs/i).waitFor();
    await calculator.press("Control+z");

    await expect(screen.getByRole("button", "Add x variable")).toHaveCount(1);
    await expect(screen.getByRole("img", /caption xs/)).toHaveCount(1);
  });

  test("Ctrl+Z after dragging a point puts the list's value back", async ({ app, screen, browser }) => {
    const calculator = await dataPage(app, screen, ["xs:={1,2,4,12}"]);
    await addVariable(screen, "X", "xs");
    await screen.getByRole("img", /dot plot of xs/i).waitFor();
    // The last point, 12, a tenth of the range in from the right edge of -0.1…13.1; dragged to the middle.
    await browser.evaluate(dragPoint, [12, 6]);
    await calculator.press("Control+ArrowLeft");
    await expectList(screen, calculator, "xs", /\{1,2,4,(5\.9|6\.?)\d*\}/);
    await calculator.press("Control+ArrowRight");
    await screen.getByRole("img", /dot plot of xs/i).waitFor();

    await calculator.press("Control+z");
    await calculator.press("Control+ArrowLeft");
    await expectList(screen, calculator, "xs+0", /\{1,2,4,12\}/);

    await expect(screen.getByRole("status")).toHaveText("xs+0. Result: {1,2,4,12}");
  });

  test("Ctrl+Z takes back a whole plot the Assistant set up at once", async ({ app, screen, browser }) => {
    await app.open("/");
    await screen.getByRole("button", "New Calculator document").waitFor();
    await installAssistant(browser, screen);
    await screen.getByRole("button", "New Calculator document").tap();
    const calculator = screen.getByRole("application", "CAS calculator");
    for (const line of ["xs:={1,2,4}", "ys:={2,3,9}"]) for (const k of [...line, "Enter"]) await calculator.press(k);
    await calculator.press("Control+i");
    await screen.getByRole("menuitem", /Add Data & Statistics$/).tap();
    await screen.getByRole("status").filter({ hasText: "Data & Statistics" }).waitFor();
    await browser.evaluate(async () => {
      await (window as unknown as { tools: Tools }).tools.configure_data_stats!.execute({ x: "xs", y: "ys", plot: "xyline", regression: "LinRegMx", diagnostics: true });
    });
    await screen.getByRole("img", /ys/i).first().waitFor();

    await calculator.press("Control+z");

    await expect(screen.getByRole("button", "Add x variable")).toHaveCount(1);
  });
});
