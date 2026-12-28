// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import type { App, Screen } from "e2e";
import { openCalculator } from "./helpers";
import { exportTns } from "../features/cas/tns/export";
import { DEFAULT_SETTINGS } from "../features/cas/engine/evaluate";
import { parse } from "../features/cas/math/ast";
import { astToRow } from "../features/cas/math/tree";
import { newPage, type CasDocument, type GraphsPage } from "../features/cas/state/document";

/**
 * A graph 20 across and 40 up with a circle of radius 3 about the origin, a segment from (3,0)
 * to (0,4) with its length, and the right angle between them at the origin, opened from a .tns
 * written by Axiom's own export (never a TI file).
 */
async function openDrawings(app: App, screen: Screen, more: Partial<GraphsPage> = {}) {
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
  const doc: CasDocument = { title: "drawings", active: 0, pages: [{ ...page, editing: null, window, geo: { objects, tool: null, sel: null }, ...more }] };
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
  await screen.getByRole("img", /^Geometry: \d+ objects/).waitFor();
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

/** Where the page's own points are, and where the line drawn across the graph is above or below each, in pixels from the graph's top. */
function pointsAndLine() {
  const graph = document.querySelector<HTMLCanvasElement>('canvas[aria-label^="Graph of"]')!;
  const box = graph.getBoundingClientRect();
  const scale = graph.width / box.width;
  const dots = [...document.querySelectorAll('svg[aria-label^="Geometry:"] circle')].map((e) => e.getBoundingClientRect());
  return dots.map((d) => {
    const x = Math.round((d.x + d.width / 2 - box.x) * scale);
    const column = graph.getContext("2d")!.getImageData(x, 0, 1, graph.height).data;
    // The line's pixels are the coloured ones; the axes and numbers are grey.
    const line = Array.from({ length: graph.height }, (_, y) => y).filter((y) => Math.max(...column.slice(y * 4, y * 4 + 3)) - Math.min(...column.slice(y * 4, y * 4 + 3)) > 60 && column[y * 4 + 3]! > 120);
    return { dot: d.y + d.height / 2 - box.y, line: line.length ? (line[0]! + line.at(-1)! + 1) / 2 / scale : null };
  });
}

/** Clicks on the graph at (x, y) in a window 20 across and 40 up. */
function clickGraph([x, y, button]: number[]) {
  const box = document.querySelector('canvas[aria-label^="Graph of"]')!.getBoundingClientRect();
  const at = { clientX: box.left + ((x! + 10) / 20) * box.width, clientY: box.top + ((20 - y!) / 40) * box.height };
  const target = document.elementFromPoint(at.clientX, at.clientY)!;
  const send = (type: string) => target.dispatchEvent(new PointerEvent(type, { ...at, pointerId: 1, button, buttons: button ? 2 : 1, bubbles: true, cancelable: true }));
  Element.prototype.setPointerCapture = () => undefined;
  send("pointerdown");
  send("pointerup");
  if (button) target.dispatchEvent(new MouseEvent("contextmenu", { ...at, button, bubbles: true, cancelable: true }));
}

// What's drawn on a graph is in the graph's own units, along both its axes (checked on a real CX II CAS).
describe("drawings on a graph", () => {
  test("a circle and a length follow both axes in a window that isn't square", async ({ app, screen, browser }) => {
    await openDrawings(app, screen);

    // 3 of the 20 across, 3 of the 40 up.
    await expect.poll(() => browser.evaluate(circleOnGraph)).toEqual([0.15, 0.075]);
    await expect(screen.getByText("5 u")).toBeVisible();
  });

  test("points sit on the line through them, and new ones land there, at the top, middle and bottom", async ({ app, screen, browser }) => {
    const at = [-6, 0, 6].map((x, i) => ({ id: "ABC"[i]!, kind: "point" as const, x, y: 3 * x }));
    await openDrawings(app, screen, { functions: [{ n: 1, text: "3x", row: astToRow(parse("3x")) }], geo: { objects: at, tool: null, sel: null } });
    await screen.getByText(/^f1\(x\)=/).waitFor();
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Geometry$/).tap();
    await screen.getByRole("menuitem", /Points & Lines$/).tap();
    await screen.getByRole("menuitem", /^1 Point \(p\)/).tap();

    for (const x of [-5, 1, 5]) await browser.evaluate(clickGraph, [x, 3 * x, 0]);

    await expect(screen.getByRole("img", /^Geometry: 6 objects/)).toBeVisible();
    const off = (await browser.evaluate(pointsAndLine)).map((p) => (p.line === null ? Infinity : Math.abs(p.dot - p.line)));
    expect(off.length).toBe(6);
    expect(Math.max(...off)).toBeLessThan(1);
  });

  test("a right-click on a triangle's side opens its own ctrl menu, and Delete takes the triangle away", async ({ app, screen, browser }) => {
    const corners = [[-6, -12], [6, -12], [0, 6]].map(([x, y], i) => ({ id: "ABC"[i]!, kind: "point" as const, x: x!, y: y! }));
    await openDrawings(app, screen, { geo: { objects: [...corners, { id: "p1", kind: "polygon", pts: ["A", "B", "C"] }], tool: null, sel: null } });

    // Just under the bottom side: outside the triangle, but on its line.
    await browser.evaluate(clickGraph, [2, -12.05, 2]);
    await screen.getByRole("menuitem", /Delete$/).tap();

    await expect(screen.getByRole("img", /^Geometry: 3 objects/)).toBeVisible();
  });

  test("the wheel still zooms the graph once something is drawn on it, and the drawing with it", async ({ app, screen, browser }) => {
    await openDrawings(app, screen);

    await browser.evaluate(wheelOverGraph);

    await expect.poll(() => browser.evaluate(circleOnGraph)).toEqual([0.173, 0.086]);
  });

  test("Display Digits and a Graphing Angle of Gradian are what's measured on the graph is written in", async ({ app, screen }) => {
    await openDrawings(app, screen);
    await screen.getByRole("group", "Keypad").getByRole("button", "menu").tap();
    await screen.getByRole("menuitem", /Settings\.\.\.$/).tap();
    const settings = screen.getByRole("dialog", "Graphs & Geometry Settings");
    await settings.getByRole("button", "Float 4").tap();
    await screen.getByRole("listbox", "Display Digits").getByRole("option", "Fix 2").tap();
    await settings.getByRole("button", "Auto").tap();
    await screen.getByRole("listbox", "Graphing Angle").getByRole("option", "Gradian").tap();

    await settings.getByRole("button", "OK").tap();

    await expect(screen.getByText("100.00 grad")).toBeVisible();
    await expect(screen.getByText("5.00 u")).toBeVisible();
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
