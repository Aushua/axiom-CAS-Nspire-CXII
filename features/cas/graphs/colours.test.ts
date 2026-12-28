// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { newPage, type GraphsPage } from "../state/document";
import { autoColour, NAMED_COLOURS, numberColour } from "./colours";

const page = (over: Partial<GraphsPage> = {}): GraphsPage => ({
  ...(newPage("graphs") as GraphsPage),
  functions: [{ n: 1, text: "x", row: [] }, { n: 2, text: "2x", row: [] }],
  relations: [{ n: 1, text: "x=1", row: [], op: "=" }],
  ...over,
});

describe("A new graph's colour", () => {
  it("goes by its own number, in the handheld's order", () => {
    expect([1, 2, 3, 4, 5, 6, 7, 8, 13].map(numberColour)).toEqual(["Blue", "Red", "Black", "Purple", "Green", "Orange", "Brown", "Blue", "Orange"]);
    for (let n = 1; n < 8; n++) expect(NAMED_COLOURS[numberColour(n)]).toMatch(/^#/);
  });

  it("is the same whatever else is on the page, for every kind but a differential equation", () => {
    for (const kind of ["fn", "rel", "par", "polar", "seq", "custom", "scatter"] as const) expect([1, 2, 3].map((n) => autoColour(page(), kind, n))).toEqual(["Blue", "Red", "Black"]);
    expect([1, 2].map((n) => autoColour(page(), "de", n))).toEqual(["Brown", "Purple"]);
  });

  it("stays what it was on a page saved before", () => {
    const old = page({ numbered: undefined });
    expect([1, 2, 3, 7].map((n) => autoColour(old, "fn", n))).toEqual(["Blue", "Red", "Green", "Blue"]);
    // After the two functions, then after the relation.
    expect([autoColour(old, "rel", 1), autoColour(old, "seq", 1), autoColour(old, "custom", 1)]).toEqual(["Green", "Orange", "Purple"]);
  });
});
