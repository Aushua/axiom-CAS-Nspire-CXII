// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { nameSpot } from "./labels";

describe("a point's name", () => {
  const room = { w: 640, h: 426 };
  const p = { x: 100, y: 100 };
  const side = (lines: { x: number; y: number }[][] = [], at = p, boxes: { x: number; y: number; w: number; h: number }[] = []) => {
    const s = nameSpot(at, 11, 20, room, lines, boxes);
    return [Math.sign(s.x - at.x), Math.sign(s.y - at.y)];
  };

  it("goes under it to its right, as on the handheld", () => {
    expect(side()).toEqual([1, 1]);
    expect(side([[{ x: 0, y: 100 }, p, { x: 60, y: 20 }]])).toEqual([1, 1]);
  });

  it("goes elsewhere round it when a line, words or the screen's edge are there", () => {
    // The top of a triangle: its sides go down from it.
    expect(side([[{ x: 60, y: 180 }, p, { x: 130, y: 180 }]])).toEqual([1, -1]);
    expect(side([], p, [{ x: 100, y: 120, w: 80, h: 14 }])).toEqual([1, -1]);
    expect(side([], { x: 635, y: 420 })).toEqual([-1, -1]);
    // With no clear place, where the handheld has it.
    expect(side([], p, [{ x: 100, y: 100, w: 200, h: 200 }])).toEqual([1, 1]);
  });
});
