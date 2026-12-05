// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../engine/evaluate";
import { parse } from "../math/ast";
import { astToRow, chars } from "../math/tree";
import { newDocument } from "../state/document";
import { axiomFile, axiomMember, axiomName, fatten, isShareFragment, lean, pack, readAxiom, readShareFragment, shareFragment, unpack } from "./share";

const saved = () => ({ doc: { ...newDocument("calculator", "Homework 3") }, settings: DEFAULT_SETTINGS, definitions: ["a:=5", "f(x):=x^2"] });

describe("share links", () => {
  it("round-trips a document through the fragment", () => {
    const s = saved();
    const hash = shareFragment(s);
    expect(isShareFragment(hash)).toBe(true);
    expect(hash).toMatch(/^#=[A-Za-z0-9_-]+$/);
    expect(readShareFragment(hash)).toEqual(s);
  });

  const onePlusOne = () => {
    const doc = newDocument("calculator", "Untitled");
    doc.pages[0] = { kind: "calculator", id: 1, problem: 1, history: [{ id: 2, input: chars("1+1"), inputText: "1+1", output: chars("2"), outputText: "2" }], edit: doc.pages[0]!.kind === "calculator" ? doc.pages[0]!.edit : null!, sel: null };
    return { doc, settings: DEFAULT_SETTINGS, definitions: [] };
  };

  it("keeps a small document's link short", () => {
    expect(shareFragment(onePlusOne()).length).toBeLessThan(30);
  });

  it("still opens a link made before (the dictionary is frozen)", () => {
    expect(readShareFragment("#=oyy9EOjPwEo_GmZdeoQRAA")).toEqual(onePlusOne());
  });

  it("drops definitions later ones replace", () => {
    const s = { ...saved(), definitions: ["w:=[]", "w:=[1]", "w:=[1,2]", "v:=[]", "w:=[1,2]", "v:=[1,4]"] };
    expect(readShareFragment(shareFragment(s))?.definitions).toEqual(["w:=[1,2]", "v:=[1,4]"]);
  });

  it("packs typed characters as text and gets back exactly what it packed", () => {
    const ch = (c: string) => ({ t: "ch", c });
    const tricky = {
      cells: ["1", "'quoted", ""],
      rows: [[ch("'"), ch("a"), ch("'"), ch("b")], [ch("x"), { t: "ch", c: "ab" }, ch("😀")], [{ t: "frac", num: [ch("1")], den: [ch("2")] }], []],
      entry: { input: [ch("1"), ch("+"), ch("1")], inputText: "1+1", output: [{ t: "sup", exp: [ch("2")] }], outputText: "^2" },
      empty: { input: [], inputText: "" },
    };
    expect(unpack(JSON.parse(JSON.stringify(pack(tricky))))).toEqual(tricky);
    expect(pack(tricky.entry)).toEqual({ inputText: "1+1", output: [{ t: "sup", exp: ["2"] }], outputText: "^2" });
  });

  it("leaves out what the document holds twice, and gets it all back", () => {
    const row = (t: string) => astToRow(parse(t));
    const w = ["465", "5.5", "3.0"];
    const doc = newDocument("calculator", "Twice");
    doc.pages = [
      { kind: "calculator", id: 1, problem: 1, history: [{ id: 2, input: row("1/2+x^2"), inputText: "1/2+x^2", output: row("x^2+1/2"), outputText: "x^2+1/2" }], edit: { row: [], cursor: { path: [], index: 0 } }, sel: null },
      // A row that isn't what its text parses to (typed differently) stays as it is.
      { kind: "graphs", ...newDocument("graphs").pages[0]!, functions: [{ n: 1, text: "x^2", row: row("x^2") }, { n: 2, text: "x/2", row: chars("x/2") }] } as never,
      { kind: "lists", id: 3, problem: 1, cols: [{ name: "w", cells: w, values: w }, { name: "lw", formula: "=log(w)", cells: ["=1"], values: ["1", "log(5.5)"] }], sel: { row: 0, col: 0 }, edit: null },
    ];
    doc.problems = { "2": ["w:=[465,5.5,3.0]", "b:=2"] };
    const s = { doc, settings: DEFAULT_SETTINGS, definitions: ["w:=[465,5.5,3.0]", "lw:=[1,log10(5.5)]"] };
    const thin = JSON.stringify(lean(s));
    expect(thin).toContain('"input":true');
    expect(thin).toContain('"output":true');
    expect(thin).toContain('"values":[0,0,0]');
    expect(thin).toContain('"definitions":[0,"lw:=');
    expect(thin).toContain('"2":[0,"b:=2"]');
    expect(thin).toContain('"row":[{"t":"ch","c":"x"},{"t":"ch","c":"/"}');
    expect(fatten(JSON.parse(thin))).toEqual(s);
    expect(readShareFragment(shareFragment(s))).toEqual(s);
  });

  it("reads a fragment the browser percent-encoded", () => {
    const s = saved();
    expect(readShareFragment(encodeURI(shareFragment(s)))).toEqual(s);
  });

  it("refuses a cut-short or foreign fragment", () => {
    const hash = shareFragment(saved());
    expect(readShareFragment(hash.slice(0, hash.length - 10))).toBeNull();
    expect(readShareFragment("#doc=2.abc")).toBeNull();
    expect(readShareFragment("#top")).toBeNull();
  });
});

describe(".axiom files", () => {
  it("round-trips an .axiom file and names it as a saved document", () => {
    const s = saved();
    expect(readAxiom(axiomFile(s))).toEqual(s);
    expect(readAxiom("{}")).toBeNull();
    expect(readAxiom("not json")).toBeNull();
    expect(axiomName("Quiz.axiom")).toBe("Quiz.tns");
    expect(axiomName("Game.py.axiom")).toBe("Game.py");
    expect(axiomName(axiomMember("Unit 1/Quiz.tns"))).toBe("Unit 1/Quiz.tns");
    expect(axiomName(axiomMember("Game.py"))).toBe("Game.py");
  });
});
