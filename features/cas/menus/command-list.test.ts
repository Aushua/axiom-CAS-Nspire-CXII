// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { searchCommands } from "@/lib/command-search";
import { menuPathOf } from "../ai/menu-paths";
import { calculatorMenu } from "./calculator-menu";
import { paletteCommands } from "./command-list";
import { DOC_MENU } from "./doc-menus";

const list = paletteCommands(calculatorMenu, DOC_MENU);

describe("paletteCommands", () => {
  it("gives solve its menu path and keys, and finds it first", () => {
    const at = menuPathOf("solve")!;
    const solve = list.find((c) => c.label === "solve()")!;
    expect(solve.path.join(" ▸ ")).toBe(at.path);
    expect(solve.keys).toBe(at.keys);
    expect(solve.action).toEqual({ kind: "insert", text: "solve(" });
    expect(searchCommands(list, "solve")[0]).toBe(solve);
  });

  it("lists the document menu and leaves out greyed items", () => {
    expect(list.some((c) => c.group === "Document" && c.path.join(" ▸ ") === "File ▸ New Document")).toBe(true);
    expect(list.every((c) => c.action)).toBe(true);
  });

  it("adds Catalog commands the menus don't have, once each", () => {
    const labels = list.map((c) => c.label.toLowerCase());
    expect(labels.filter((l) => l === "solve()")).toHaveLength(1);
    expect(list.some((c) => c.group === "Catalog")).toBe(true);
    expect(new Set(list.map((c) => c.id)).size).toBe(list.length);
  });
});
