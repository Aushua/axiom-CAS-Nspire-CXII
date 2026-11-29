// SPDX-License-Identifier: GPL-3.0-or-later
// Tests for the Graphs model's pure helpers.
import { describe, expect, it } from "vitest";
import { marksAfterEdit, placePointLabels } from "./model";

describe("placePointLabels", () => {
  type Box = { left: number; top: number; w: number };
  const overlaps = (a: Box, b: Box, h: number) => a.left < b.left + b.w && b.left < a.left + a.w && Math.abs(a.top - b.top) < h;

  it("puts a lone label below right of its point", () => {
    const [at] = placePointLabels([{ x: 100, y: 100, w: 40, h: 12 }], 400, 300, 3);
    expect(at!.left).toBeGreaterThan(100);
    expect(at!.top).toBeGreaterThan(100);
  });

  it("keeps close points' labels apart (a parabola's roots and vertex)", () => {
    const pts = [
      { x: 270, y: 450, w: 50, h: 16 },
      { x: 336, y: 450, w: 50, h: 16 },
      { x: 303, y: 455, w: 80, h: 16 },
    ];
    const at = placePointLabels(pts, 600, 540, 3);
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) expect(overlaps({ ...at[i]!, w: pts[i]!.w }, { ...at[j]!, w: pts[j]!.w }, 16)).toBe(false);
  });

  it("keeps a label on screen at the right edge", () => {
    const [at] = placePointLabels([{ x: 390, y: 100, w: 40, h: 12 }], 400, 300, 3);
    expect(at!.left + 40).toBeLessThanOrEqual(400);
  });
});

describe("marksAfterEdit", () => {
  const page = {
    functions: [
      { n: 1, text: "x^2-4" },
      { n: 2, text: "x" },
    ],
    marks: [
      { kind: "point" as const, fn: 1, x: 2, y: 0 },
      { kind: "point" as const, fn: 2, x: 0, y: 0 },
      { kind: "area" as const, fn: 2, other: 1, a: 0, b: 1, value: 1 },
    ],
  };
  it("drops the old function's points and areas when it changes", () => {
    expect(marksAfterEdit(page, 1, "x^2-9")).toEqual([page.marks[1]]);
  });
  it("keeps everything when the expression is the same", () => {
    expect(marksAfterEdit(page, 1, "x^2-4")).toBe(page.marks);
  });
});

describe("placePointLabels with writing to avoid", () => {
  it("moves a label off an axis number", () => {
    // The point at the origin; the x-axis's "1" sits just below right, where the label would go.
    const [at] = placePointLabels([{ x: 100, y: 100, w: 30, h: 12 }], 400, 300, 3, [{ left: 105, top: 104, w: 8, h: 10 }]);
    expect(at!.left + 30 <= 105 || at!.top + 12 <= 104).toBe(true);
  });
});
