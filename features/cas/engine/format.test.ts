// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { parse } from "../math/ast";
import { print } from "../math/print";
import { canonical } from "./canonical";
import { format, formatFloat } from "./format";

const shown = (raw: string) => print(format(raw, { hint: "none", digits: 6, vars: ["x"] }));

describe("Giac's answer in the handheld's form", () => {
  it.each([
    ["sqrt(2)/2", "√(2)/2"],
    ["3/4", "3/4"],
    ["[1,2,3]", "[1,2,3]"],
    ["0.333333333333", "0.333333"],
  ])("%s shows as %s", (raw, out) => expect(shown(raw)).toBe(out));
});

describe("canonical order", () => {
  it.each([
    ["1+x", "x+1"],
    ["x^2+1+x", "x^2+x+1"],
    ["2+x+x^3", "x^3+x+2"],
    ["b*a", "a*b"],
    ["x*2", "2*x"],
  ])("%s → %s", (input, out) => expect(print(canonical(parse(input)))).toBe(out));
});

// Float 6 as TI's software shows it: six significant digits from 1 up, six places below 1,
// and E form only past 10^6 or below 10^−6.
describe("Float 6", () => {
  it.each([
    [0.0227501, "0.02275"],
    [0.0282475, "0.028248"],
    [5.9049e-6, "0.000006"],
    [1.37781e-4, "0.000138"],
    [0.0000015, "0.000002"],
    [9.53674e-7, "9.53674E-7"],
    [5e-7, "5.E-7"],
    [76.40776, "76.4078"],
    [123456.7, "123457."],
    [999999.5, "1000000."],
    [1234567.8, "1.23457E6"],
    [-0.0571429, "-0.057143"],
  ])("%s → %s", (x, out) => expect(formatFloat(x, 6)).toBe(out));
});

// The handheld's own forms of a few answers.
describe("handheld forms", () => {
  it.each([
    ["1/exp(1)", "ℯ^(-1)"],
    ["3/exp(2)", "3*ℯ^(-2)"],
    ["-1/exp(1)+1", "1-ℯ^(-1)"],
    ["x*a*2", "2*a*x"],
    ["(x*y)^2", "x^2*y^2"],
    ["(2*x)^3", "8*x^3"],
    ["sqrt(x)*x", "x^(3/2)"],
    ["2/3*sqrt(x)*x", "2*x^(3/2)/3"],
    ["sin(x)/cos(x)", "tan(x)"],
    ["-2*sin(2*x)/cos(2*x)", "-2*tan(2*x)"],
    ["cos(x)/sin(x)", "1/(tan(x))"],
    ["tan(x)^2+1", "1/(cos(x))^2"],
    ["-cos(x)^2+1", "(sin(x))^2"],
    ["2*x^3*exp(2*x)+3*x^2*exp(2*x)", "(2*x^3+3*x^2)*ℯ^(2*x)"],
    ["-x^2*exp(-x)+2*x*exp(-x)", "(2*x-x^2)*ℯ^(-x)"],
  ])("%s → %s", (raw, out) => expect(print(format(raw, { hint: "plain", digits: 6 }))).toBe(out));
});
