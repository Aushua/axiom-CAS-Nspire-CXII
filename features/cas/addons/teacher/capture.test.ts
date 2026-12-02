// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import type { CasDocument } from "../../state/document";
import { captureDocument, capturePage } from "./capture";

const doc = {
  title: "T",
  active: 0,
  pages: [
    {
      kind: "calculator",
      id: 1,
      history: [
        { id: 1, input: [], output: [], inputText: "2+2", outputText: "4" },
        { id: 2, input: [], output: [], inputText: "3*3", outputText: "9" },
      ],
      edit: {},
      sel: null,
    },
    { kind: "lists", id: 2, cols: [{ name: "x", formula: "", cells: ["1", "2"] }], sel: { row: 2, col: 0 }, edit: null },
    { kind: "geometry", id: 3, objects: [{ id: "a", kind: "point", x: 1, y: 2 }] },
    { kind: "notes", id: 4, paras: [["The answer is ", { math: "2+2", out: "4" }]] },
  ],
} as unknown as CasDocument;

describe("the working a student sends", () => {
  it("is a Calculator page's history, a line each", () => {
    expect(capturePage(doc, 0)).toEqual([
      { i: "2+2", o: "4" },
      { i: "3*3", o: "9" },
    ]);
  });

  it("is a spreadsheet's columns, a construction or a note's text", () => {
    expect(capturePage(doc, 1)[0]).toMatchObject({ p: true, o: "A (x): 1, 2" });
    expect(capturePage(doc, 2)[0]?.o).toContain("point a");
    expect(capturePage(doc, 3)[0]?.o).toBe("The answer is 2+2 = 4");
  });

  it("names the page a calculator entry came from in the whole document", () => {
    const all = captureDocument(doc);
    expect(all[0]).toEqual({ i: "1.1 · 2+2", o: "4" });
    expect(all).toHaveLength(5);
  });
});
