// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { deflateSync, strToU8 } from "fflate";
import { toBase64Url } from "../files/share";
import { addKey, chipOf, chips, lessonLink, LINK, newStep, readLessonLink, tidy, type Lesson } from "./lesson";

const empty: Lesson = { id: "l1", title: "Solving", start: "calculator", steps: [] };

describe("lessons", () => {
  it("records keys into steps, never leaving an empty one behind", () => {
    let l = addKey(empty, { k: "menu" });
    l = addKey(l, { k: "char", c: "3" });
    l = newStep(newStep(l));
    l = addKey(l, { k: "enter" });
    expect(l.steps.map((s) => s.keys.length)).toEqual([2, 1]);
    expect(tidy(newStep(l)).steps).toHaveLength(2);
    expect(tidy({ ...empty, title: "  " }).title).toBe("Untitled lesson");
  });

  it("shows typing as one keycap and other keys by name", () => {
    const keys = [{ k: "menu" }, { k: "char", c: "3" }, { k: "char", c: "1" }, { k: "text", text: "x^2" }, { k: "right" }, { k: "enter" }] as const;
    expect(chips([...keys])).toEqual(["menu", "31x^2", "▶", "enter"]);
    expect(chipOf([...keys])).toEqual([0, 1, 1, 1, 2, 3]);
  });

  it("goes through a link and back", () => {
    const l: Lesson = { ...empty, steps: [{ caption: "Open Solve", keys: [{ k: "menu" }, { k: "char", c: "3" }, { k: "char", c: "1" }] }, { caption: "", keys: [] }] };
    const link = lessonLink(l);
    expect(link.startsWith(LINK)).toBe(true);
    expect(readLessonLink(link)).toEqual(tidy(l));
  });

  it("refuses a damaged or hostile link", () => {
    const pack = (v: unknown) => LINK + toBase64Url(deflateSync(strToU8(JSON.stringify(v))));
    expect(readLessonLink("#lesson=nonsense")).toBeNull();
    expect(readLessonLink("#=abc")).toBeNull();
    expect(readLessonLink(pack({ id: "x", title: "t", steps: [{ caption: "", keys: [{ k: 1 }] }] }))).toBeNull();
    expect(readLessonLink(pack({ id: "x", title: "t", steps: [{ caption: "", keys: [{ k: "char", c: "x".repeat(50) }] }] }))).toBeNull();
    expect(readLessonLink(pack({ id: "x", title: "t", steps: Array.from({ length: 201 }, () => ({ caption: "", keys: [] })) }))).toBeNull();
  });
});
