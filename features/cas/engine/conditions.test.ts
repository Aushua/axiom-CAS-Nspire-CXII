// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { parse } from "../math/ast";
import { print } from "../math/print";
import { simplified } from "./conditions";

const said = (t: string) => {
  const a = simplified(parse(t));
  return a && print(a);
};

// The handheld's answers, checked on a real CX II CAS.
describe("conditions joined by and, or, xor and not", () => {
  it.each([
    ["x>1 and x<5", "1<x<5"],
    ["5>x and x>1", "1<x<5"],
    ["0≤x≤3", "0≤x≤3"],
    ["x≥1 and x≤1", "x=1"],
    ["x=1 and x=1", "x=1"],
    ["x=1 and x=2", "false"],
    ["x>1 and x>3", "x>3"],
    ["x>1 and x<0", "false"],
    ["x=1 and x>0", "x=1"],
    ["x>ln(3) and x>1", "x>ln(3)"],
    ["x>1.5 and x<2", "1.5<x<2"],
    ["y=2 and x=1 and y=2", "x=1 and y=2"],
    ["x>1 and y<5 and x<5", "1<x<5 and y<5"],
    ["x^2=4 and x>0", "x^2=4 and x>0"],
  ])("%s is %s", (typed, want) => expect(said(typed)).toBe(want));
  it.each([
    ["x>1 or x<0", "x<0 or x>1"],
    ["x>1 or x<3", "true"],
    ["x<2 or x>2", "x≠2"],
    ["x=1 or x>0", "x>0"],
    ["1<x or x=1", "x≥1"],
    ["x=3 or x=1 or x=2", "x=1 or x=2 or x=3"],
    ["x>1 and x<5 or x=5", "1<x≤5"],
    ["x=7 or x>1 and x<5", "1<x<5 or x=7"],
    ["x=1 or y=2 or x>0", "x>0 or y=2"],
    ["(x=1 or x=2) and x>1", "x=2"],
    ["(x=1 or y=2) and x=1", "x=1"],
    ["(x=1 or y=2) and (x=3 or y=4)", "x=1 and y=4 or x=3 and y=2"],
    ["x=3 and y=1 or x=2 and y=4", "x=2 and y=4 or x=3 and y=1"],
  ])("%s is %s", (typed, want) => expect(said(typed)).toBe(want));
  it.each([
    ["x≠2 and x<5 and x>-5", "x≠2 and -5<x<5"],
    ["x≠2 and x≠3 and x>0", "x>0 and x≠2 and x≠3"],
    ["not (x=1 and y=2)", "x≠1 or y≠2"],
    ["not (x>1 and x<5)", "x≤1 or x≥5"],
    ["not (x=1 or x=2)", "x≠1 and x≠2"],
    ["x=1 xor y=2", "x≠1 and y=2 or x=1 and y≠2"],
    ["x>1 xor y=2", "x>1 and y≠2 or x≤1 and y=2"],
    ["x=1 xor x=2", "x=1 or x=2"],
    ["x=1 xor x=1", "false"],
    ["x>a and x<b", "a<x<b"],
    ["x>a and x<a", "false"],
    ["x=a and x≠a", "false"],
    ["x=1 and true", "x=1"],
  ])("%s is %s", (typed, want) => expect(said(typed)).toBe(want));
  it("leaves what isn't a condition", () => {
    expect(said("5 and 3")).toBeNull();
    expect(said("x=1 and y")).toBeNull();
  });
});
