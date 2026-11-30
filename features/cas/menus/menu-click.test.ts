// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { calculatorMenu } from "./calculator-menu";
import { clickAsKeys, menuKeyPress, openMenu, type MenuState } from "./menu";
import { itemAt } from "./menu-paths";
import { sub, type Menu, type MenuAction } from "./types";

/** Where the keys leave the menu: its state, or the action picked. */
function press(menu: Menu, state: MenuState, keys: ReturnType<typeof clickAsKeys>): { state: MenuState | null; action?: MenuAction } {
  let r: { state: MenuState | null; action?: MenuAction } = { state };
  for (const k of keys) r = menuKeyPress(menu, r.state!, k);
  return r;
}

describe("a click as keys", () => {
  it("picks the same item from wherever the menu stands", () => {
    // Highlight on Solve inside Algebra; clicks on another Algebra item, a top-level menu, and an item in another menu.
    const at: MenuState = { path: [2, 0] };
    expect(clickAsKeys(calculatorMenu, at, [2, 3])).toEqual([{ k: "char", c: "4" }]);
    for (const path of [[2, 3], [3, 0], [0, 2]]) {
      const item = itemAt(calculatorMenu, path)!;
      const r = press(calculatorMenu, at, clickAsKeys(calculatorMenu, at, path));
      if (item.items) expect(r.state).toEqual({ path: [...path, 0] });
      else expect(r.action).toBe(item.action);
    }
  });
  it("opens a submenu the way a click does", () => {
    const r = press(calculatorMenu, openMenu(), clickAsKeys(calculatorMenu, openMenu(), [2]));
    expect(r.state).toEqual({ path: [2, 0] });
  });
  it("crosses a panel's grid with the arrows", () => {
    const grid = [sub("a", []), sub("b", []), sub("c", [])].map((x, i) => ({ ...x, items: undefined, action: { kind: "insert", text: String(i) } as MenuAction }));
    const state: MenuState = { path: [2], cols: 3 };
    const keys = clickAsKeys(grid, state, [1]);
    expect(keys).toEqual([{ k: "right" }, { k: "right" }, { k: "enter" }]);
    expect(press(grid, state, keys).action).toBe(grid[1]!.action);
  });
});
