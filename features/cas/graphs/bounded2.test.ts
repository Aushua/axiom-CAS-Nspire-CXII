import { describe, expect, it } from "vitest";
import { allIntersections, intersections } from "./bounded";
import type { GraphWindow, Samples } from "./model";

const w = { xmin: -2, xmax: 5, ymin: -1, ymax: 4 } as GraphWindow;
const line: Samples = { n: 1, xs: [], ys: [] };
for (let x = -2; x <= 5.0001; x += 0.05) { line.xs.push(x); line.ys.push(x); }
const vert: Samples = { n: 1001, xs: [3, 3], ys: [w.ymin, w.ymax] };
const vert2: Samples = { n: 1002, xs: [4, 4], ys: [w.ymin, w.ymax] };

describe("snapping sees every graph on the page", () => {
  it("a vertical relation meets y=x at (3,3)", () => {
    const r = intersections(line, vert, w);
    expect(r.length).toBe(1);
    expect(r[0]!.x).toBeCloseTo(3, 9);
    expect(r[0]!.y).toBeCloseTo(3, 9);
  });
  it("parallel verticals never meet", () => {
    expect(intersections(vert, vert2, w)).toEqual([]);
  });
  it("all-pairs finds the origin and (3,3) together", () => {
    const pts = allIntersections([line], [vert], w);
    expect(pts.some((p) => Math.abs(p.x) < 1e-6 && Math.abs(p.y) < 1e-6)).toBe(true);
    expect(pts.some((p) => Math.abs(p.x - 3) < 1e-6 && Math.abs(p.y - 3) < 1e-6)).toBe(true);
  });
});
