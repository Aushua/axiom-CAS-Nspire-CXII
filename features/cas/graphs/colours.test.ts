// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { NAMED_COLOURS, numberColour } from "./colours";
import { CURVE } from "./graphs-app";

describe("A new sequence's colour", () => {
  it("goes by its own number, in the functions' order", () => {
    expect([1, 2, 3, 7].map(numberColour)).toEqual(["Blue", "Red", "Green", "Blue"]);
    expect([1, 2, 3, 4, 5, 6].map((n) => NAMED_COLOURS[numberColour(n)])).toEqual(CURVE);
  });
});
