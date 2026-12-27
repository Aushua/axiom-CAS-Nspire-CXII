// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import type { App, Screen } from "e2e";
import { openCalculator } from "./helpers";
import { exportTns } from "../features/cas/tns/export";
import { DEFAULT_SETTINGS } from "../features/cas/engine/evaluate";
import { newPage, type CasDocument, type GraphsPage } from "../features/cas/state/document";

/**
 * A graph 20 across and 40 up with a circle of radius 3 about the origin, a segment from (3,0)
 * to (0,4) with its length, and the right angle between them at the origin, opened from a .tns
 * written by Axiom's own export (never a TI file).
 */
async function openDrawings(app: App, screen: Screen) {
  const page = newPage("graphs") as GraphsPage;
  const objects: NonNullable<GraphsPage["geo"]>["objects"] = [
    { id: "O", kind: "point", x: 0, y: 0 },
    { id: "P", kind: "point", x: 3, y: 0 },
    { id: "Q", kind: "point", x: 0, y: 4 },
    { id: "c1", kind: "circle", centre: "O", through: "P" },
    { id: "s1", kind: "segment", a: "P", b: "Q" },
    { id: "m1", kind: "measure", what: "length", of: ["s1"] },
    { id: "m2", kind: "measure", what: "angle", of: ["P", "O", "Q"] },
  ];
  const window = { ...page.window, xmin: -10, xmax: 10, ymin: -20, ymax: 20 };
  const doc: CasDocument = { title: "drawings", active: 0, pages: [{ ...page, editing: null, window, geo: { objects, tool: null, sel: null } }] };
  const file = Buffer.from(exportTns(doc, DEFAULT_SETTINGS).bytes);

  await openCalculator(app, screen);
  const calculator = screen.getByRole("application", "CAS calculator");
  const keypad = screen.getByRole("group", "Keypad");
  await keypad.getByRole("button", "home").tap();
  await calculator.press("2");
  const documents = screen.getByRole("listbox", "My Documents");
  await documents.waitFor();
  await keypad.getByRole("button", "menu").tap();
  await screen.getByRole("menuitem", /Upload/).setInputFiles({ name: "drawings.tns", mimeType: "application/octet-stream", buffer: file });
  await documents.getByRole("option", /^drawings/).tap();
  await calculator.press("Enter");
  await screen.getByRole("img", /^Geometry: 7 objects/).waitFor();
}

/** The circle's half-width and half-height, as parts of the graph's width and height. */
function circleOnGraph() {
  const svg = document.querySelector('svg[aria-label^="Geometry:"]')!;
  const plot = svg.getBoundingClientRect();
  const sizes = [...svg.querySelectorAll<SVGGraphicsElement>("circle, ellipse")].map((e) => e.getBBox());
  const drawn = sizes.reduce((a, b) => (b.width > a.width ? b : a));
  return [drawn.width / 2 / plot.width, drawn.height / 2 / plot.height].map((v) => Math.round(v * 1000) / 1000);
}

/** A turn of the wheel towards the graph's top left, on whatever is really under the pointer there. */
function wheelOverGraph() {
  const plot = document.querySelector('svg[aria-label^="Geometry:"]')!.getBoundingClientRect();
  const at = { clientX: plot.left + plot.width / 4, clientY: plot.top + plot.height / 4 };
  document.elementFromPoint(at.clientX, at.clientY)!.dispatchEvent(new WheelEvent("wheel", { ...at, deltaY: -100, bubbles: true, cancelable: true }));
}

// What's drawn on a graph is in the graph's own units, along both its axes (checked on a real CX II CAS).
describe("drawings on a graph", () => {
  test("a circle and a length follow both axes in a window that isn't square", async ({ app, screen, browser }) => {
    await openDrawings(app, screen);

    // 3 of the 20 across, 3 of the 40 up.
    await expect.poll(() => browser.evaluate(circleOnGraph)).toEqual([0.15, 0.075]);
    await expect(screen.getByText("5 u")).toBeVisible();
  });

  test("the wheel still zooms the graph once something is drawn on it, and the drawing with it", async ({ app, screen, browser }) => {
    await openDrawings(app, screen);

    await browser.evaluate(wheelOverGraph);

    await expect.poll(() => browser.evaluate(circleOnGraph)).toEqual([0.173, 0.086]);
  });

  test("an angle on a graph follows Graphing Angle: the document's radians, then degrees", async ({ app, screen }) => {
    await openDrawings(app, screen);
    await screen.getByText("1.571 rad").waitFor();
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Settings\.\.\.$/).tap();
    const settings = screen.getByRole("dialog", "Graphs & Geometry Settings");
    await settings.getByRole("button", "Auto").tap();
    await screen.getByRole("listbox", "Graphing Angle").getByRole("option", "Degree").tap();

    await settings.getByRole("button", "OK").tap();

    await expect(screen.getByText("90°")).toBeVisible();
    await expect(screen.getByText("1.571 rad")).toHaveCount(0);
  });
});
