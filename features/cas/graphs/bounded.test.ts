import { describe, expect, it } from "vitest";
import { AXIS_X, areaX, axisSamples, horizontalArea, intersections, nearest } from "./bounded";
import type { GraphWindow, Samples } from "./model";

const w = { xmin: -2, xmax: 3, ymin: -1, ymax: 4 } as GraphWindow;
const sq: Samples = { n: 2, xs: [], ys: [] };
for (let x = -2; x <= 3.0001; x += 0.02) { sq.xs.push(x); sq.ys.push(x * x); }
const lin: Samples = { n: 1, xs: sq.xs.slice(), ys: sq.xs.slice() };
const ax = axisSamples(AXIS_X, w);

describe("bounded area (CX II parity)", () => {
  it("snaps to a tangent touch: x² meets the x-axis at 0", () => {
    const r = intersections(sq, ax, w);
    expect(r.length).toBe(1);
    expect(Math.abs(r[0]!.x)).toBeLessThan(1e-4);
  });
  it("finds a plain crossing: x meets the x-axis at 0", () => {
    const r = intersections(lin, ax, w);
    expect(r.length).toBe(1);
    expect(Math.abs(r[0]!.x)).toBeLessThan(1e-6);
  });
  it("hover grabs the axis like a graph", () => {
    const hit = nearest([sq, ax], 0.5, 0.005, w, 320, 240, 14);
    expect(hit?.n).toBe(AXIS_X);
  });
  it("area is order-independent and always positive", () => {
    expect(areaX(sq, ax, 0, 1)).toBeCloseTo(1 / 3, 3);
    expect(areaX(ax, sq, 0, 1)).toBeCloseTo(areaX(sq, ax, 0, 1), 9);
  });
  it("y-axis strips: area beside x² from y=0 to 1 is 2/3", () => {
    expect(horizontalArea(sq, 0, 1, 1)).toBeCloseTo(2 / 3, 2);
  });
});
