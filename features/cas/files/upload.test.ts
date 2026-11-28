// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { strToU8 } from "fflate";
import { DEFAULT_SETTINGS } from "../engine/evaluate";
import { newDocument } from "../state/document";
import { axiomFile } from "./share";
import { record, zipPaths } from "./upload";

describe("zip upload paths", () => {
  it("drops a shared top folder and macOS clutter", () => {
    const m = zipPaths([
      "Documents/",
      "Documents/.DS_Store",
      "__MACOSX/Documents/._.DS_Store",
      "Documents/Games/Tetris.tns",
      "Documents/themes.csv",
    ]);
    expect([...m.values()]).toEqual(["Games/Tetris.tns", "themes.csv"]);
  });
  it("keeps paths when files sit at the top", () => {
    expect([...zipPaths(["a.tns", "Games/b.tns"]).values()]).toEqual(["a.tns", "Games/b.tns"]);
  });
  it("keeps the folder when the top level mixes folders", () => {
    expect([...zipPaths(["A/x.tns", "B/y.tns"]).values()]).toEqual(["A/x.tns", "B/y.tns"]);
  });
});

describe("uploaded .axiom files", () => {
  it("keeps one as a document under its .tns name, and refuses a broken one", () => {
    const saved = { doc: newDocument("calculator", "Quiz"), settings: DEFAULT_SETTINGS, definitions: [] };
    const rec = record("My Documents/Unit 1/Quiz.axiom", strToU8(axiomFile(saved)));
    expect(rec.path).toBe("My Documents/Unit 1/Quiz.tns");
    expect(rec.doc).toEqual(saved);
    expect(rec.bytes).toBeUndefined();
    expect(() => record("My Documents/Bad.axiom", strToU8("{"))).toThrow(/isn't an Axiom document/);
    expect(record("My Documents/a.tns", new Uint8Array([1])).bytes).toEqual(new Uint8Array([1]));
  });
});
