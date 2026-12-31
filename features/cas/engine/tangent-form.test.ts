// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Tangent and normal lines, and the order of a quadratic's complex pair, each
 * checked on a real CX II CAS:
 *
 *   AXIOM_BENCH=1 npx vitest run features/cas/engine/tangent-form
 */
import { beforeAll, describe, expect, it } from "vitest";
import { parse } from "../math/ast";
import { print } from "../math/print";
import { DEFAULT_SETTINGS, evaluate, type Giac } from "./evaluate";
import { toGiac } from "./translate";

const on = import.meta.env.MODE === "bench" || process.env.AXIOM_BENCH === "1";
let giac: Giac;
describe.skipIf(!on)("On the engine", () => {
  beforeAll(async () => {
    // @ts-expect-error a plain script, without types
    giac = (await (await import("../../../scripts/node-engine.ts")).nodeEngine()).giac;
  });
  const answer = async (line: string) => {
    const r = await evaluate(line, giac, { settings: DEFAULT_SETTINGS });
    return r.ok ? print(r.output) : r.error;
  };
  const inGiac = (s: string) => toGiac(parse(s), { angle: "rad", mode: "auto" } as never);

  it.each([
    ["tangentLine(2^x,x,2)", "4*ln(2)*x-4*(2*ln(2)-1)"],
    ["normalLine(2^x,x,2)", "(8*ln(2)+1)/(2*ln(2))-x/(4*ln(2))"],
    ["tangentLine(3^x,x,2)", "9*ln(3)*x-9*(2*ln(3)-1)"],
    ["normalLine(3^x,x,2)", "(81*ln(3)+2)/(9*ln(3))-x/(9*ln(3))"],
    ["tangentLine(ℯ^(2*x),x,2)", "2*ℯ^4*x-3*ℯ^4"],
    ["tangentLine(ln(x),x,2)", "x/2+ln(2)-1"],
    ["normalLine(ln(x),x,2)", "-2*x+ln(2)+4"],
    ["tangentLine(ln(2*x),x,2)", "x/2+2*ln(2)-1"],
    ["normalLine(ln(2*x),x,2)", "2*(ln(2)+2)-2*x"],
    ["tangentLine(x*ln(x),x,2)", "(ln(2)+1)*x-2"],
    ["normalLine(x*ln(x),x,2)", "2*((ln(2))^2+ln(2)+1)/(ln(2)+1)-x/(ln(2)+1)"],
    ["tangentLine(x*ℯ^x,x,2)", "3*ℯ^2*x-4*ℯ^2"],
    ["tangentLine(sin(x),x,2)", "cos(2)*x-2*cos(2)+sin(2)"],
    ["normalLine(sin(x),x,2)", "(sin(2)*cos(2)+2)/(cos(2))-x/(cos(2))"],
    ["tangentLine(cos(x),x,2)", "-sin(2)*x+cos(2)+2*sin(2)"],
    ["normalLine(cos(x),x,2)", "x/(sin(2))+(sin(2)*cos(2)-2)/(sin(2))"],
    ["tangentLine(sin(2*x),x,2)", "2*cos(4)*x-4*cos(4)+sin(4)"],
    ["normalLine(sin(2*x),x,2)", "(sin(4)*cos(4)+1)/(cos(4))-x/(2*cos(4))"],
    ["tangentLine(x*sin(x),x,2)", "(2*cos(2)+sin(2))*x-4*cos(2)"],
    ["normalLine(x*sin(x),x,2)", "2*(2*sin(2)*cos(2)+(sin(2))^2+1)/(2*cos(2)+sin(2))-x/(2*cos(2)+sin(2))"],
    ["tangentLine(√(x),x,2)", "√(2)*x/4+√(2)/2"],
    ["normalLine(√(x),x,2)", "5*√(2)-2*√(2)*x"],
    ["tangentLine(√(2*x+1),x,2)", "√(5)*x/5+3*√(5)/5"],
    ["normalLine(√(2*x+1),x,2)", "3*√(5)-√(5)*x"],
    ["tangentLine(1/x,x,2)", "1-x/4"],
    ["normalLine(1/x,x,2)", "4*x-15/2"],
    ["tangentLine(1/(x^2+1),x,2)", "13/25-4*x/25"],
    ["normalLine(1/(x^2+1),x,2)", "25*x/4-123/10"],
    ["tangentLine(ln(x)/x,x,2)", "(2*ln(2)-1)/2-(ln(2)-1)*x/4"],
    ["normalLine(ln(x)/x,x,2)", "4*x/(ln(2)-1)+((ln(2))^2-ln(2)-16)/(2*(ln(2)-1))"],
    ["tangentLine(ℯ^(-x),x,2)", "3*ℯ^(-2)-ℯ^(-2)*x"],
    ["tangentLine(x^2*ℯ^x,x,2)", "8*ℯ^2*x-12*ℯ^2"],
    ["tangentLine(x^3-2*x,x,2)", "10*x-16"],
    ["normalLine(x^3-2*x,x,2)", "21/5-x/10"],
    ["tangentLine(sin(x),x,π/6)", "√(3)*x/2-(π*√(3)-6)/12"],
    ["normalLine(sin(x),x,π/6)", "(2*π*√(3)+9)/18-2*√(3)*x/3"],
    ["tangentLine(x*sin(x),x,π/6)", "(π*√(3)+6)*x/12-π^2*√(3)/72"],
    ["tangentLine(tan(x),x,π/6)", "4*x/3-(2*π-3*√(3))/9"],
    ["normalLine(tan(x),x,π/6)", "(3*π+8*√(3))/24-3*x/4"],
    ["tangentLine(cos(2*x),x,π/6)", "(π*√(3)+3)/6-√(3)*x"],
    ["normalLine(cos(2*x),x,π/6)", "√(3)*x/3-(π*√(3)-9)/18"],
    ["tangentLine(sin(x)^2,x,π/6)", "√(3)*x/2-(π*√(3)-3)/12"],
    ["normalLine(sin(x)^2,x,π/6)", "(4*π*√(3)+9)/36-2*√(3)*x/3"],
    ["tangentLine(x^2,x,a)", "2*a*x-a^2"],
    ["normalLine(x^2,x,a)", "(2*a^2+1)/2-x/(2*a)"],
    ["tangentLine(1/x,x,a)", "2/a-x/a^2"],
    ["normalLine(1/x,x,a)", "a^2*x-(a^4-1)/a"],
    ["tangentLine(ln(x),x,a)", "x/a+ln(a)-1"],
    ["tangentLine(ℯ^x,x,a)", "ℯ^a*x-(a-1)*ℯ^a"],
    ["tangentLine(√(x),x,a)", "x/(2*√(a))+√(a)/2"],
    ["tangentLine(a*x^2,x,a)", "2*a^2*x-a^3"],
    ["normalLine(a*x^2,x,a)", "(2*a^4+1)/(2*a)-x/(2*a^2)"],
    ["tangentLine(1.5*x^2,x,1.5)", "4.5*x-3.375"],
    ["normalLine(1.5*x^2,x,1.5)", "3.70833-0.222222*x"],
    ["tangentLine(x^2,x,1.5)", "3.*x-2.25"],
    ["normalLine(x^2,x,1.5)", "2.75-0.333333*x"],
    ["tangentLine(0.5*x^3,x,1.5)", "3.375*x-3.375"],
    ["normalLine(0.5*x^3,x,1.5)", "2.13194-0.296296*x"],
    ["tangentLine(ℯ^(0.5*x),x,1.5)", "1.0585*x+0.52925"],
    ["normalLine(ℯ^(0.5*x),x,1.5)", "3.5341-0.944733*x"],
    ["tangentLine(sin(x),x,1.5)", "0.070737*x+0.891389"],
    ["normalLine(sin(x),x,1.5)", "22.2027-14.1368*x"],
    ["normalLine(sin(x)*cos(x)+x,x,2)", null],
    ["tangentLine(log(x),x,2)", null],
    ["normalLine(log(x),x,2)", null],
    ["normalLine(ln(x)/(x+1),x,3)", null],
  ])("%s is %s", async (entry, want) => {
    const out = await answer(entry);
    if (want) expect(out).toBe(want);
    // The line meets the curve where it should, with the slope it should.
    const [, kind, f, at] = /^(\w+)Line\((.*),x,([^,]*)\)$/.exec(entry)!;
    const value = async (s: string) => Number((await giac(`evalf(subst(subst(${s},x,${inGiac(at!)}),a,1.3))`)).trim());
    const [y, m, k, s] = [await value(inGiac(out)), await value(`diff(${inGiac(out)},x)`), await value(inGiac(f!)), await value(`diff(${inGiac(f!)},x)`)];
    expect(Math.abs(y - k), out).toBeLessThan(1e-4 * (1 + Math.abs(k)));
    expect(Math.abs(kind === "tangent" ? m - s : m * s + 1), out).toBeLessThan(1e-4 * (1 + Math.abs(s)));
  });

  it.each([
    ["cSolve(-x^2+2*x-5=0,x)", "x=1+2*i or x=1-2*i"],
    ["cZeros(-x^2+2*x-5,x)", "{1+2*i,1-2*i}"],
    ["cSolve(-x^2-4=0,x)", "x=2*i or x=-2*i"],
    ["cZeros(-x^2-4,x)", "{2*i,-2*i}"],
    ["cSolve(-2*x^2+x-1=0,x)", "x=1/4+√(7)/4*i or x=1/4-√(7)/4*i"],
    ["cZeros(-2*x^2+x-1,x)", "{1/4+√(7)/4*i,1/4-√(7)/4*i}"],
    ["cSolve(-x^2+x-1=0,x)", "x=1/2+√(3)/2*i or x=1/2-√(3)/2*i"],
    ["cZeros(-x^2+x-1,x)", "{1/2+√(3)/2*i,1/2-√(3)/2*i}"],
    ["cSolve(-0.5*x^2+x-3=0,x)", "x=1.+2.23607*i or x=1.-2.23607*i"],
    ["cSolve(5-2*x+x^2=0,x)", "x=1+2*i or x=1-2*i"],
    ["cZeros(5-2*x+x^2,x)", "{1+2*i,1-2*i}"],
    ["cSolve(-(x^2+1)=0,x)", "x=i or x=-i"],
    ["cZeros(-(x^2+1),x)", "{i,-i}"],
    ["cSolve(-x^2=4,x)", "x=2*i or x=-2*i"],
    ["cSolve(2-x^2=6,x)", "x=2*i or x=-2*i"],
    ["cSolve(1=-x^2,x)", "x=i or x=-i"],
    ["cSolve(x-x^2=6,x)", "x=1/2+√(23)/2*i or x=1/2-√(23)/2*i"],
  ])("%s is %s", async (entry, want) => expect(await answer(entry)).toBe(want));
});
