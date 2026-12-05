// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { deflateSync, strToU8 } from "fflate";
import { toBase64Url } from "../../files/share";
import type { Key } from "../../keys";
import type { Menu } from "../../menus/types";
import { capOf, keysOf, lessonLink, LINK, menuClosed, menuPicked, migrate, newStep, readLessonLink, record, startRec, tidy, writeCaption, type Lesson, type Where } from "./lesson";

const calc: Where = { nav: false, menu: false, dialog: false, kind: "calculator", page: "p1" };
const inMenu: Where = { ...calc, menu: true };
const home: Where = { nav: true, menu: false, dialog: false };
const type = (r: ReturnType<typeof startRec>, s: string, at = calc) => Array.from(s).reduce((r, c) => record(r, { k: "char", c }, at), r);
const MENU: Menu = [
  { label: "Actions" },
  { label: "Number" },
  { label: "Algebra", items: [{ label: "Solve", action: { kind: "insert", text: "solve(" } }] },
] as Menu;

describe("recording", () => {
  it("runs typing into one keycap and takes a typo back with its del", () => {
    let r = type(startRec("l", calc), "solvr");
    r = record(r, { k: "backspace" }, calc);
    r = type(r, "e(x^2=4,x)");
    r = record(r, { k: "enter" }, calc);
    expect(r.lesson.steps[0]!.items).toEqual(["solve(x^2=4,x)", { k: "enter" }]);
    expect(r.lesson.steps[0]!.caption).toBe("Type solve(x^2=4,x), then press enter");
  });

  it("starts a new step after enter works something out, and on another page", () => {
    let r = record(type(startRec("l", calc), "1+1"), { k: "enter" }, calc);
    r = type(r, "2+2");
    expect(r.lesson.steps.map((s) => s.items)).toEqual([["1+1", { k: "enter" }], ["2+2"]]);
    r = record(r, { k: "nextPage" }, calc);
    r = type(r, "x", { ...calc, kind: "graphs", page: "p2" });
    expect(r.lesson.steps).toHaveLength(3);
  });

  it("turns getting to the first page from Home into the lesson's start", () => {
    let r = startRec("l", home);
    r = record(r, { k: "char", c: "1" }, home);
    r = record(r, { k: "char", c: "1" }, { ...home, menu: true });
    r = type(r, "solve(");
    expect(r.lesson.start).toBe("calculator");
    expect(r.lesson.steps[0]!.items).toEqual(["solve("]);
  });

  it("keeps a menu pick as its own keys, and a menu closed unused as nothing", () => {
    let r = record(startRec("l", calc), { k: "menu" }, calc);
    for (const k of [{ k: "down" }, { k: "esc" }, { k: "char", c: "3" }] as Key[]) r = record(r, k, inMenu);
    r = menuPicked(r, MENU, [2, 0]);
    r = type(r, "x=1,x)");
    expect(keysOf(r.lesson.steps[0]!.items)[1]).toEqual({ k: "char", c: "3" });
    expect(r.lesson.steps[0]!.items.slice(0, 3)).toEqual([{ k: "menu" }, { k: "char", c: "3" }, { k: "char", c: "1" }]);
    expect(r.lesson.steps[0]!.caption).toBe("Choose Algebra ▸ Solve, then type x=1,x)");

    let c = record(r, { k: "menu" }, calc);
    c = menuClosed(record(c, { k: "esc" }, inMenu));
    expect(c.lesson.steps[0]!.items).toEqual(r.lesson.steps[0]!.items);
  });

  it("keeps a caption the teacher wrote", () => {
    let r = writeCaption(type(startRec("l", calc), "1"), 0, "Mine");
    r = type(r, "2");
    expect(r.lesson.steps[0]!.caption).toBe("Mine");
    expect(newStep(newStep(r)).lesson.steps).toHaveLength(2);
  });

  it("lights each key's keycap", () => {
    const items = ["ab", { k: "enter" } as Key];
    expect(keysOf(items)).toHaveLength(3);
    expect(capOf(items)).toEqual([0, 0, 1]);
  });

  it("reads lessons kept before steps held items", () => {
    expect(migrate({ id: "x", title: "t", steps: [{ caption: "", keys: [{ k: "enter" }] } as never] }).steps[0]!.items).toEqual([{ k: "enter" }]);
  });
});

describe("links", () => {
  const l: Lesson = {
    id: "l1",
    title: "Solving",
    start: "calculator",
    steps: [
      { caption: "Choose Algebra ▸ Solve", items: [{ k: "menu" }, { k: "char", c: "3" }, { k: "char", c: "1" }, "x^2=4,x)", { k: "enter" }, { k: "template", id: "frac" } as Key, { k: "zzz" } as unknown as Key] },
      { caption: "", items: [] },
    ],
  };

  it("goes through a link and back, keeping one copy however often it's opened", () => {
    const link = lessonLink(l);
    expect(link.startsWith(LINK)).toBe(true);
    const back = readLessonLink(link)!;
    expect({ ...back, id: "l1" }).toEqual(tidy(l));
    expect(readLessonLink(link)!.id).toBe(back.id);
  });

  it("is much shorter than the lesson's JSON", () => {
    const long: Lesson = { ...l, steps: Array.from({ length: 6 }, (_, i) => ({ caption: `Type ${i}x^2+3x-4, then press enter`, items: [`${i}x^2+3x-4`, { k: "enter" } as Key] })) };
    expect(lessonLink(long).length).toBeLessThan(JSON.stringify(long).length / 2);
  });

  it("refuses a damaged or hostile link", () => {
    const pack = (v: unknown) => LINK + toBase64Url(deflateSync(strToU8(JSON.stringify(v))));
    expect(readLessonLink(`${LINK}nonsense`)).toBeNull();
    expect(readLessonLink("#=abc")).toBeNull();
    expect(readLessonLink(pack(["t", 0, ["", 999]]))).toBeNull();
    expect(readLessonLink(pack(["t", "nowhere", ["", 0]]))).toBeNull();
    expect(readLessonLink(pack(["t", 0, ["", ["x".repeat(50)]]]))).toBeNull();
    expect(readLessonLink(pack(["t", 0, ...Array.from({ length: 201 }, () => ["", 0])]))).toBeNull();
  });
});
