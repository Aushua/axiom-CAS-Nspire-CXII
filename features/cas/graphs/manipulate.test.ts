// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { decimalsFor, dragShape, grab, shapeAt, shapeOf, shapeText, type Shape } from "./manipulate";

const close = (s: Shape | null, want: Record<string, number | string>) => {
  expect(s).not.toBeNull();
  for (const [k, v] of Object.entries(want)) {
    const got = (s as Record<string, number | string>)[k];
    if (typeof v === "number") expect(got as number).toBeCloseTo(v, 9);
    else expect(got).toBe(v);
  }
};

describe("dragging a graph", () => {
  it("knows the graphs it can drag, written any way", () => {
    close(shapeOf("0.5*x+1"), { kind: "line", m: 0.5, b: 1 });
    close(shapeOf("x^2"), { kind: "quad", a: 1, h: 0, k: 0 });
    close(shapeOf("2*(x-3)^2+1"), { kind: "quad", a: 2, h: 3, k: 1 });
    close(shapeOf("x^2-4*x"), { kind: "quad", a: 1, h: 2, k: -4 });
    close(shapeOf("sin(x)"), { kind: "wave", f: "sin", a: 1, b: 1, c: 0, d: 0 });
    close(shapeOf("3*cos(2*x+π)-1"), { kind: "wave", f: "cos", a: 3, b: 2, c: -Math.PI, d: -1 });
    expect(shapeOf("x^3")).toBeNull();
    expect(shapeOf("a*x+1")).toBeNull();
    expect(shapeOf("sin(x)+cos(x)")).toBeNull();
    expect(shapeOf("sin(x^2)")).toBeNull();
    expect(shapeOf("sin(x)", false)).toBeNull();
  });

  it("slides a parabola by its vertex and stretches it by an arm, as the handheld did", () => {
    const q = shapeOf("x^2")!;
    const g = grab(q, 0, 0, -10, 10);
    expect(g.mode).toBe("move");
    const moved = dragShape(g, 1.71, -1.19);
    expect(shapeText(moved, 2, 2)).toBe("(x-1.71)^2-1.19");
    const arm = grab(moved, 3, shapeAt(moved, 3), -10, 10);
    expect(arm.mode).toBe("stretch");
    const s = dragShape(arm, 3, shapeAt({ ...moved, a: 2.15 } as Shape, 3));
    expect(shapeText(s, 2, 2)).toBe("2.15*(x-1.71)^2-1.19");
  });

  it("turns a line about the middle of the window, or slides it near there", () => {
    const l = shapeOf("0.5*x+1")!;
    const turn = grab(l, -4, -1, -10, 10);
    expect(turn.mode).toBe("stretch");
    expect(shapeText(dragShape(turn, -4, 1 - 0.28 * 4), 2, 2)).toBe("0.28*x+1");
    const slide = grab({ kind: "line", m: 0.28, b: 1 }, -1, 0.72, -10, 10);
    expect(slide.mode).toBe("move");
    expect(shapeText(dragShape(slide, -1, 0.72 + 0.83), 2, 2)).toBe("0.28*x+1.83");
  });

  it("stretches a wave by a trough about the crossing beside it", () => {
    const w = shapeOf("sin(x)")!;
    const g = grab(w, -Math.PI / 2, -1, -10, 10);
    expect(g.mode).toBe("stretch");
    const s = dragShape(g, -Math.PI / 2 / 0.89, -2.08);
    expect(shapeText(s, 2, 2)).toBe("2.08*sin(0.89*x)");
  });

  it("slides a wave by a crossing", () => {
    const w: Shape = { kind: "wave", f: "sin", a: 2.08, b: 0.89, c: 0, d: 0 };
    const g = grab(w, -Math.PI / 0.89, 0, -10, 10);
    expect(g.mode).toBe("move");
    const s = dragShape(g, -Math.PI / 0.89 + 0.77 / 0.89, 0.48);
    expect(shapeText(s, 2, 2)).toBe("2.08*sin(0.89*x-0.77)+0.48");
  });

  it("writes as many decimals as a pixel is worth", () => {
    expect(decimalsFor(20 / 900)).toBe(2);
    expect(decimalsFor(200 / 900)).toBe(1);
    expect(decimalsFor(2000 / 900)).toBe(0);
  });
});
