// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { commandForCombo, NO_PALETTE_PREFS, parsePalettePrefs, withAlias, withHidden, withHotkey } from "./palette-prefs";

describe("the command palette's settings", () => {
  it("keeps an alias trimmed, replaces it, and removes it when emptied", () => {
    const one = withAlias(NO_PALETTE_PREFS, "menu 1 1 Solve", "  half  ");
    expect(one.aliases["menu 1 1 Solve"]).toBe("half");
    expect(withAlias(one, "menu 1 1 Solve", "split").aliases["menu 1 1 Solve"]).toBe("split");
    expect(withAlias(one, "menu 1 1 Solve", "  ").aliases).toEqual({});
  });

  it("keeps one command per combination when a shortcut changes", () => {
    const one = withHotkey(NO_PALETTE_PREFS, "a", "Alt+F");
    const two = withHotkey(one, "a", "Alt+G");
    expect(two.hotkeys).toEqual({ a: "Alt+G" });
    expect(commandForCombo(two, "Alt+G")).toBe("a");
    expect(commandForCombo(two, "Alt+F")).toBeUndefined();
    expect(withHotkey(two, "a", null).hotkeys).toEqual({});
  });

  it("hides and shows once, whatever is asked twice", () => {
    const one = withHidden(NO_PALETTE_PREFS, "x", true);
    expect(withHidden(one, "x", true)).toBe(one);
    expect(withHidden(one, "x", false).hidden).toEqual([]);
  });

  it("reads junk in storage as no setting", () => {
    expect(parsePalettePrefs(null)).toEqual(NO_PALETTE_PREFS);
    expect(parsePalettePrefs([1, 2])).toEqual(NO_PALETTE_PREFS);
    expect(parsePalettePrefs({ aliases: [], hotkeys: "no", hidden: ["a", "a", 3, ""] })).toEqual({
      aliases: {},
      hotkeys: {},
      hidden: ["a"],
    });
    expect(parsePalettePrefs({ aliases: { a: "  " }, hotkeys: { b: "Alt+B" }, hidden: [] }).aliases).toEqual({});
    expect(parsePalettePrefs({ aliases: { a: "half" }, hotkeys: { b: "Alt+B" }, hidden: [] }).aliases).toEqual({ a: "half" });
  });
});
