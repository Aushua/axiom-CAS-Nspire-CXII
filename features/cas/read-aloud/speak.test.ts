// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { readable, said, sentences } from "./speak";

describe("Read Aloud's words", () => {
  it("reads powers, fractions and an equation as words", () => {
    expect(readable("x^2=4")).toBe("x squared equals 4");
    expect(readable("x^3+1")).toBe("x cubed plus 1");
    expect(readable("1/2")).toBe("1 over 2");
    expect(readable("x^(n+1)")).toBe("x to the power of n plus 1");
  });
  it("reads the symbols and functions a voice would skip or spell", () => {
    expect(readable("π≤x")).toBe("pi is less than or equal to x");
    expect(readable("√2")).toBe("square root of 2");
    expect(readable("−3")).toBe("minus 3");
    expect(readable("sin(x)")).toBe("sine of x");
    expect(readable("ln(2)")).toBe("natural log of 2");
    expect(readable("sqrt(50)")).toBe("square root of 50");
  });
  it("leaves a name it doesn't know, and a decimal's point, alone", () => {
    expect(readable("f(2.5)")).toBe("f 2.5");
    expect(readable("2.5*3")).toBe("2.5 times 3");
  });
  it("cuts text into sentences, a line at a time", () => {
    expect(sentences("Solve for x. Then check it.\nDone")).toEqual(["Solve for x.", "Then check it.", "Done"]);
    expect(said("2+2=4")).toEqual(["2 plus 2 equals 4"]);
    // A bracket leaves a space before the full stop that ended the line.
    expect(said("sqrt(50) equals 5 root 2 .")).toEqual(["square root of 50 equals 5 root 2."]);
  });
});
