// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The command palette's list (Ctrl+Shift+K): every working item of the page's menu
 * and the document menu, then the Catalog's commands the menus don't cover.
 * Each says where it lives ("Algebra ▸ Solve") and the keys that reach it on
 * the handheld ("menu 3 1"), so the palette also teaches the menus.
 */
import { CATALOG, catalogInsert } from "../catalog/commands";
import { menuKey, type Menu, type MenuAction } from "./types";

export type Command = {
  id: string;
  /** "solve()" for a command that types a call, else the menu's label. */
  label: string;
  group: string;
  /** Where it lives in the menu ("Algebra", "Solve") and the keys that reach it ("menu 3 1"); empty for a Catalog command. */
  path: string[];
  keys: string;
  /** A Catalog command's syntax line, shown instead of a path. */
  syntax?: string;
  /** The menu's labels, so "algebra" finds everything under Algebra. */
  words: string[];
  hint?: string;
  action: MenuAction;
};

/** solve( → solve(); anything else (a template, a dialog, " and ") keeps the menu's label. */
const callLabel = (a: MenuAction) => (a.kind === "insert" ? /^([^\s(]+)\($/.exec(a.text.trim())?.[1] : undefined);

function fromMenu(menu: Menu, opener: string): Command[] {
  const out: Command[] = [];
  const walk = (items: Menu, at: number[], labels: string[]) =>
    items.forEach((it, i) => {
      const here = [...at, i];
      const names = [...labels, it.label.replace(/\.\.\.$|…$/, "")];
      if (it.items) walk(it.items, here, names);
      // No action: greyed (not built, or not usable just now), so it isn't offered.
      else if (it.action) {
        const keys = `${opener} ${here.map(menuKey).join(" ")}`;
        const call = callLabel(it.action);
        const label = call ? `${call}()` : names.at(-1)!;
        out.push({ id: `${keys} ${label}`, label, group: opener === "doc" ? "Document" : names[0]!, path: names, keys, words: names, hint: it.hint, action: it.action });
      }
    });
  walk(menu, [], []);
  return out;
}

export function paletteCommands(pageMenu: Menu, docMenu: Menu): Command[] {
  const menus = [...fromMenu(pageMenu, "menu"), ...fromMenu(docMenu, "doc")];
  const listed = new Set(menus.map((c) => c.label.toLowerCase()));
  const catalog = CATALOG.flatMap((e): Command[] => {
    const label = e.name.endsWith("(") ? `${e.name})` : e.name;
    if (listed.has(label.toLowerCase())) return [];
    return [{ id: `catalog ${e.name}`, label, group: "Catalog", path: [], keys: "", syntax: e.syntax, words: [], action: { kind: "insert", text: catalogInsert(e) } }];
  });
  return [...menus, ...catalog];
}
