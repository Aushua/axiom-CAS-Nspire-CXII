// SPDX-License-Identifier: GPL-3.0-or-later
// Tests for the reply's citations.
import { describe, expect, it } from "vitest";
import { chars } from "../../math/tree";
import { newDocument, newPage, type CasDocument } from "../../state/document";
import { citeReply, resolveCite } from "./citations";

function doc(): CasDocument {
  const d = newDocument("calculator", "T");
  const calc = d.pages[0]!;
  if (calc.kind === "calculator")
    calc.history = [
      { id: 1, input: chars("solve(x^2=4,x)"), inputText: "solve(x^2=4,x)", output: chars("x=-2 or x=2"), outputText: "x=-2 or x=2" },
      { id: 2, input: chars("2+3"), inputText: "2+3", output: chars("5"), outputText: "5" },
    ] as typeof calc.history;
  const g = newPage("graphs");
  if (g.kind === "graphs") g.functions = [{ n: 1, text: "x^2-4", row: chars("x^2-4") }];
  d.pages.push(g, newPage("notes"));
  return d;
}

describe("resolveCite", () => {
  it("points at an entry, a function and a page", () => {
    const d = doc();
    expect(resolveCite("1.1 entry 2", d)).toMatchObject({ page: 0, item: { entry: 2 }, title: "1.1 Calculator · entry 2", detail: "2+3 → 5" });
    expect(resolveCite("1.2 Graphs f1", d)).toMatchObject({ page: 1, item: { fn: 1 }, detail: "f1(x) = x^2-4" });
    expect(resolveCite("1.3", d)).toMatchObject({ page: 2, title: "1.3 Notes" });
  });
  it("refuses what isn't there", () => {
    const d = doc();
    expect(resolveCite("1.1 entry 9", d)).toBeNull();
    expect(resolveCite("1.2 f4", d)).toBeNull();
    expect(resolveCite("2.1 entry 1", d)).toBeNull();
  });
});

describe("citeReply", () => {
  it("numbers citations in order, reusing a number for the same source", () => {
    const r = citeReply("Roots $x = \\pm 2$ [cite: 1.1 entry 1], graph [cite: 1.2 f1], again [cite: 1.1 #1].", doc());
    expect(r.text).toBe("Roots $x = \\pm 2$ [1](#axiom-cite-0), graph [2](#axiom-cite-1), again [1](#axiom-cite-0).");
    expect(r.cited.map((c) => c.title)).toEqual(["1.1 Calculator · entry 1", "1.2 Graphs · f1"]);
  });
  it("drops a citation to nothing, and one still arriving", () => {
    expect(citeReply("Done [cite: 1.1 entry 7].", doc()).text).toBe("Done.");
    expect(citeReply("x = 2 [cite: 1.1 en", doc()).text).toBe("x = 2 ");
    expect(citeReply("x [cite: 1.1 entry 1]", undefined)).toEqual({ text: "x ", cited: [] });
  });
  it("leaves code and maths alone", () => {
    expect(citeReply("`[cite: 1.1 entry 1]` and $a , b$", doc()).text).toBe("`[cite: 1.1 entry 1]` and $a , b$");
  });
});
