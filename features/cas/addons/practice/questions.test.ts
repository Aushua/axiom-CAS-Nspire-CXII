// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { parse } from "../../math/ast";
import { formProblem, fraction, poly, question, TOPICS, type Question } from "./questions";

/** The generator's own syntax as JavaScript: always explicit *, so a few swaps do it. Test-only. */
function fn(text: string): (x: number) => number {
  const js = text
    // JavaScript won't take -x**2: a leading minus becomes (-1)*.
    .replace(/(^|[(+*/^-])-/g, "$1(-1)*")
    .replace(/ℯ/g, "Math.E")
    .replace(/\^/g, "**")
    .replace(/\b(sin|cos)\(/g, "Math.$1(")
    .replace(/\bln\(/g, "Math.log(");
  return new Function("x", `return ${js};`) as (x: number) => number;
}
const d = (f: (x: number) => number, x: number) => (f(x + 1e-6) - f(x - 1e-6)) / 2e-6;
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-4 * (1 + Math.abs(b));

function right(q: Question): boolean {
  const pts = [0.37, 1.29, 2.11];
  if (q.topic === "derivative") return pts.every((x) => near(fn(q.answer)(x), d(fn(q.math), x)));
  if (q.topic === "integral") return pts.every((x) => near(d(fn(q.answer), x), fn(q.math)(x)));
  if (q.topic === "equation") {
    const [l, r] = q.math.split("=");
    return q.values!.every((v) => near(fn(l!)(Number(v)), fn(r!)(Number(v))));
  }
  return pts.every((x) => near(fn(q.answer)(x), fn(q.math)(x)));
}

describe("practice questions", () => {
  it("expect the right answer, in maths the calculator reads, for many seeds", () => {
    for (const { id } of TOPICS)
      for (let seed = 1; seed <= 300; seed++) {
        const q = question(id, seed);
        expect(() => parse(q.math), q.math).not.toThrow();
        expect(() => parse(q.answer), q.answer).not.toThrow();
        expect(right(q), `${id} ${seed}: ${q.math} → ${q.answer}`).toBe(true);
      }
  });
  it("makes the same question from the same seed", () => {
    expect(question("derivative", 42)).toEqual(question("derivative", 42));
  });
  it("writes signs and coefficients as a student would", () => {
    expect(poly([[3, "x^2"], [-5, "x"], [2, ""]])).toBe("3*x^2-5*x+2");
    expect(poly([[-1, "x"], [1, ""]])).toBe("-x+1");
    expect(poly([[0, "x"]])).toBe("0");
    expect(fraction(6, -8)).toBe("-3/4");
    expect(fraction(4, 2)).toBe("2");
  });
  it("asks for the form a question needs", () => {
    const ex = question("expand", 1);
    expect(formProblem(ex, "(x+1)^2")).toMatch(/no brackets/);
    const fr = question("fraction", 1);
    expect(formProblem(fr, "1/2+1/3")).toMatch(/one fraction/);
    expect(formProblem(fr, "2/4")).toMatch(/lowest terms/);
    expect(formProblem(fr, "5/6")).toBeNull();
    expect(formProblem(fr, " ")).toMatch(/Type an answer/);
  });
});
