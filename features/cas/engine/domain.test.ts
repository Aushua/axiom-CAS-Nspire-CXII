// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { endText, familyText, frac, intoPeriod, readDomain, toParts } from "./domain";

/** Giac's text with each bound's value, as evaluate() works them out. */
const parts = (raw: string, values: Record<string, number>) => {
  const read = readDomain(raw, "x");
  if (read === "all" || read === null) throw new Error(String(read));
  return toParts(read.map((p) => p.atoms.map((a) => ({ ...a, n: values[a.v] ?? Number(a.v) }))));
};

describe("domain", () => {
  it("reads every real, none, and something it can't read", () => {
    expect(readDomain("x", "x")).toBe("all");
    expect(readDomain("[]", "x")).toEqual([]);
    expect(readDomain("x^2>0", "x")).toBeNull();
  });

  it("joins pieces that meet at a point left out: ln(x²) is x≠0", () => {
    expect(parts("[x<0,x>0]", {})).toEqual([{ lo: null, hi: null, holes: [{ v: "0", n: 0 }] }]);
  });

  it("opens an end that is also left out: 1/√(x+3) is −3<x<∞", () => {
    expect(parts("[((x>=-3) and (x<>-3))]", {})).toEqual([{ lo: { v: "-3", n: -3, closed: false }, hi: null, holes: [] }]);
  });

  it("keeps two pieces apart, in order, with their points left out", () => {
    const p = parts("[x>=(sqrt(2)+1),x<=(-sqrt(2)+1)]", { "sqrt(2)+1": 2.414, "-sqrt(2)+1": -0.414 });
    expect(p.map((q) => [q.lo?.v ?? null, q.hi?.v ?? null])).toEqual([
      [null, "-sqrt(2)+1"],
      ["sqrt(2)+1", null],
    ]);
    expect(parts("[((x>0) and (x<>5) and (x<>3))]", {})[0]!.holes.map((h) => h.v)).toEqual(["3", "5"]);
  });

  it("writes a family of points as the handheld does", () => {
    // tan's poles: π/2 + nπ, offset taken into (−π, 0].
    expect(familyText("n1", frac(1, 1), intoPeriod(frac(1, 2), frac(1, 1)))).toBe("(2*n1-1)*π/2");
    expect(familyText("n1", frac(1, 1), frac(0, 1))).toBe("n1*π");
    expect(familyText("n1", frac(1, 2), intoPeriod(frac(1, 4), frac(1, 2)))).toBe("(2*n1-1)*π/4");
    expect(familyText("n1", frac(2, 1), frac(1, 3))).toBe("(6*n1+1)*π/3");
    expect(endText("n1", frac(2, 1), frac(0, 1))).toBe("2*n1*π");
    expect(endText("n1", frac(2, 1), frac(1, 1))).toBe("2*n1*π+π");
    expect(endText("n1", frac(2, 1), frac(-1, 2))).toBe("2*n1*π-π/2");
  });
});
