// SPDX-License-Identifier: GPL-3.0-or-later
// The keypad's letter block in both of Handheld Setup's layouts.
import { describe, expect, it } from "vitest";
import { letterRows, heldKey, holding } from "./keypad";

describe("letterRows", () => {
  for (const layout of ["ABC", "QWERTY"] as const) {
    it(`${layout} has every letter once`, () => {
      const letters = letterRows(layout)
        .rows.flat()
        .filter((s) => s?.letter)
        .map((s) => s!.label)
        .sort();
      expect(letters.join("")).toBe("abcdefghijklmnopqrstuvwxyz");
    });

    it(`${layout} fits its grid`, () => {
      const { cols, rows, space } = letterRows(layout);
      for (const row of rows.slice(0, -1)) expect(row).toHaveLength(cols);
      expect(rows.at(-1)!.length + space).toBeLessThanOrEqual(cols);
    });

    it(`${layout} keeps the same function keys`, () => {
      const fns = (l: "ABC" | "QWERTY") =>
        letterRows(l)
          .rows.flat()
          .filter((s) => s && !s.letter)
          .map((s) => s!.label)
          .sort();
      expect(fns(layout)).toEqual(fns("ABC"));
    });
  }

  it("QWERTY starts with the keyboard's top row", () => {
    expect(letterRows("QWERTY").rows[0]!.map((s) => s!.label).join("")).toBe("qwertyuiop");
  });
});

describe("heldKey", () => {
  it("lights ctrl for Control and Meta, shift for Shift, del for both delete keys", () => {
    expect(heldKey("Control")).toBe("ctrl");
    expect(heldKey("Meta")).toBe("ctrl");
    expect(heldKey("Shift")).toBe("shift");
    expect(heldKey("Delete")).toBe("del");
    expect(heldKey("Backspace")).toBe("del");
  });

  it("lights nothing for the other keys", () => {
    expect(heldKey("a")).toBeNull();
    expect(heldKey("Alt")).toBeNull();
  });
});

describe("holding", () => {
  const none = { ctrl: false, shift: false, del: false };

  it("keeps only the one pressed last", () => {
    const ctrl = holding(none, "ctrl", true);
    const both = holding(ctrl, "shift", true);
    expect(both).toEqual({ ctrl: false, shift: true, del: false });
    expect(holding(both, "ctrl", true)).toEqual({ ctrl: true, shift: false, del: false });
  });

  it("lets each key go, and leaves delete alone", () => {
    const held = holding(holding(holding(none, "del", true), "ctrl", true), "shift", true);
    expect(held).toEqual({ ctrl: false, shift: true, del: true });
    expect(holding(held, "shift", false)).toEqual({ ctrl: false, shift: false, del: true });
  });
});
