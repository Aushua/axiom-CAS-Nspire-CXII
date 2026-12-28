// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { classify, exactConic, feature, type ConicFeature } from "./conics";
import { readSurd } from "./surd";

const close = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i]!, 9));

/** The conic with these coefficients, as the engine writes them. */
const conic = (...terms: string[]) => exactConic(terms.map((t) => readSurd(t, Number(t.split("/")[0]) / Number(t.split("/")[1] ?? 1))))!;
/** What an item gives, exact: points, lines, chords' lengths and values. */
const shown = (k: ReturnType<typeof conic>, f: ConicFeature) => {
  const r = feature(k, f);
  return r && [...r.points, ...r.lines, ...r.chords, ...r.values].map((m) => (Array.isArray(m.text) ? `(${m.text.join()})` : m.text));
};

describe("conics in decimals", () => {
  it("a circle: (x−1)²+(y+2)²=9", () => {
    const k = classify([1, 0, 1, -2, 4, -4])!;
    expect(k).toMatchObject({ kind: "circle", r: 3 });
    if (k.kind === "circle") close(k.centre, [1, -2]);
  });
  it("a tilted hyperbola: xy = 1 opens along y = x", () => {
    const k = classify([0, 1, 0, 0, 0, -1])!;
    expect(k.kind).toBe("hyperbola");
    if (k.kind === "hyperbola") close([k.a, k.b, k.angle], [Math.SQRT2, Math.SQRT2, Math.PI / 4]);
  });
  it("two lines and a point aren't conics", () => {
    expect(classify([1, 0, -1, 0, 0, 0])).toBeNull();
    expect(classify([1, 0, 1, 0, 0, 0])).toBeNull();
  });
});

// Every answer here is the one a real CX II CAS writes on its graph.
describe("Analyze Conics, as the handheld answers", () => {
  it("an ellipse has two vertices, the ends of its long axis: x²/16+y²/9=1", () => {
    const k = conic("1/16", "0", "1/9", "0", "0", "-1");
    expect(shown(k, "center")).toEqual(["(0,0)"]);
    expect(shown(k, "vertices")).toEqual(["(4,0)", "(-4,0)"]);
    expect(shown(k, "foci")).toEqual(["(√(7),0)", "(-√(7),0)"]);
    expect(shown(k, "axes")).toEqual(["y=0", "x=0"]);
    expect(shown(k, "directrix")).toEqual(["x=16*√(7)/7", "x=-16*√(7)/7"]);
    expect(shown(k, "eccentricity")).toEqual(["√(7)/4"]);
    expect(shown(k, "latus")).toEqual(["9/2", "9/2"]);
    expect(shown(k, "asymptotes")).toBeNull();
    expect(shown(k, "radius")).toBeNull();
  });
  it("an ellipse standing up, off the origin: (x−1)²/4+(y−1)²/16=1", () => {
    const k = conic("1/4", "0", "1/16", "-1/2", "-1/8", "-11/16");
    expect(shown(k, "vertices")).toEqual(["(1,5)", "(1,-3)"]);
    expect(shown(k, "foci")).toEqual(["(1,2*√(3)+1)", "(1,1-2*√(3))"]);
    expect(shown(k, "axes")).toEqual(["x=1", "y=1"]);
    expect(shown(k, "directrix")).toEqual(["y=8*√(3)/3+1", "y=1-8*√(3)/3"]);
    expect(shown(k, "latus")).toEqual(["2", "2"]);
  });
  it("a hyperbola: x²/4−y²/9=1", () => {
    const k = conic("1/4", "0", "-1/9", "0", "0", "-1");
    expect(shown(k, "vertices")).toEqual(["(2,0)", "(-2,0)"]);
    expect(shown(k, "foci")).toEqual(["(√(13),0)", "(-√(13),0)"]);
    expect(shown(k, "directrix")).toEqual(["x=4*√(13)/13", "x=-4*√(13)/13"]);
    expect(shown(k, "asymptotes")).toEqual(["y=-3/2*x", "y=3/2*x"]);
    expect(shown(k, "eccentricity")).toEqual(["√(13)/2"]);
    expect(shown(k, "latus")).toEqual(["9", "9"]);
  });
  it("a parabola: y=x²/4−3", () => {
    const k = conic("-1/4", "0", "0", "0", "1", "3");
    expect(shown(k, "center")).toBeNull();
    expect(shown(k, "vertices")).toEqual(["(0,-3)"]);
    expect(shown(k, "foci")).toEqual(["(0,-2)"]);
    expect(shown(k, "axes")).toEqual(["x=0"]);
    expect(shown(k, "directrix")).toEqual(["y=-4"]);
    expect(shown(k, "eccentricity")).toEqual(["1"]);
    expect(shown(k, "latus")).toEqual(["4"]);
    const [chord] = feature(k, "latus")!.chords;
    close([...chord!.from, ...chord!.to].map(Math.abs), [2, 2, 2, 2]);
  });
  it("a circle: only its centre, its radius and an eccentricity of 0", () => {
    const k = conic("1", "0", "1", "-2", "4", "-4");
    expect(shown(k, "center")).toEqual(["(1,-2)"]);
    expect(shown(k, "radius")).toEqual(["3"]);
    expect(shown(k, "eccentricity")).toEqual(["0"]);
    for (const f of ["vertices", "foci", "axes", "directrix", "asymptotes", "latus"] as const) expect(shown(k, f)).toBeNull();
  });
  it("a tilted hyperbola: xy=4", () => {
    const k = conic("0", "1", "0", "0", "0", "-4");
    expect(shown(k, "vertices")).toEqual(["(2,2)", "(-2,-2)"]);
    expect(shown(k, "foci")).toEqual(["(2*√(2),2*√(2))", "(-2*√(2),-2*√(2))"]);
    expect(shown(k, "axes")).toEqual(["y=x", "y=-x"]);
    expect(shown(k, "directrix")).toEqual(["y=-x+2*√(2)", "y=-x-2*√(2)"]);
    expect(shown(k, "asymptotes")!.sort()).toEqual(["x=0", "y=0"]);
    expect(shown(k, "eccentricity")).toEqual(["√(2)"]);
    expect(shown(k, "latus")).toEqual(["4*√(2)", "4*√(2)"]);
  });
  it("a conic given in decimals, or turned to no simple angle, answers in decimals", () => {
    const k = conic("0.4", "0", "2/3", "0", "0", "-1");
    expect(feature(k, "vertices", (v) => v.toFixed(5))!.points.map((q) => q.text)).toEqual([["1.58114", "0.00000"], ["-1.58114", "0.00000"]]);
    expect(feature(k, "foci")!.points[0]!.x).toBeCloseTo(1, 12);
    const turned = conic("1", "1", "3", "0", "0", "-9");
    const [v] = feature(turned, "vertices", (n) => n.toFixed(5))!.points;
    // 3·√(55·(13·√5+30))/55 and −3·√(55·(10−3·√5))/55 on the handheld.
    expect(v!.text).toEqual(["3.10899", "-0.73393"]);
  });
});
