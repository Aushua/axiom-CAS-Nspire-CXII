// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The command palette's list (Ctrl+Shift+K): every working item of the page's menu
 * and the document menu, then the Catalog's commands the menus don't cover.
 * Each says where it lives ("Algebra ▸ Solve") and the keys that reach it on
 * the handheld ("menu 3 1"), so the palette also teaches the menus.
 */
import { CATALOG, catalogInsert } from "../catalog/commands";
import { PALETTE } from "./palette";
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
  /** A line under the label for a command with no menu path (a template). */
  summary?: string;
  /** The menu's labels, so "algebra" finds everything under Algebra. */
  words: string[];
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
        out.push({ id: `${keys} ${label}`, label, group: opener === "doc" ? "Document" : opener === "home 5" ? "Home" : names[0]!, path: names, keys, words: names, action: it.action });
      }
    });
  walk(menu, [], []);
  return out;
}

export function paletteCommands(pageMenu: Menu, docMenu: Menu, settingsMenu?: Menu, appMenus: Menu[] = []): Command[] {
  const menus: Command[] = [];
  const ids = new Set<string>();
  const add = (c: Command) => {
    if (ids.has(c.id)) return;
    ids.add(c.id);
    menus.push(c);
  };
  // A label is listed once: the Home menu's Document Settings is already the doc menu's.
  // Elsewhere the id is the command, so two apps' commands that share a label both stay.
  const pageAndDoc = [
    ...fromMenu(pageMenu, "menu"),
    ...appMenus.flatMap((m) => fromMenu(m, "menu")),
    ...fromMenu(docMenu, "doc"),
  ];
  pageAndDoc.forEach(add);
  if (settingsMenu) {
    const listed = new Set(pageAndDoc.map((c) => c.label.toLowerCase()));
    fromMenu(settingsMenu, "home 5").forEach((c) => {
      if (!listed.has(c.label.toLowerCase())) add(c);
    });
  }
  const listed = new Set(menus.map((c) => c.label.toLowerCase()));
  const catalog = CATALOG.flatMap((e): Command[] => {
    const label = e.name.endsWith("(") ? `${e.name})` : e.name;
    if (listed.has(label.toLowerCase())) return [];
    return [{ id: `catalog ${e.name}`, label, group: "Catalog", path: [], keys: "", syntax: e.syntax, words: [], action: { kind: "insert", text: catalogInsert(e) } }];
  });
  return [...menus, ...catalog];
}

/**
 * The templates key's grid (menus/palette.tsx) as commands: each cell that
 * inserts maths or asks for its size, so "fraction" finds the template the
 * grid holds. A greyed cell has nothing to insert and stays out.
 */
export function templateCommands(): Command[] {
  return PALETTE.flatMap((c): Command[] => {
    const action: MenuAction | undefined = c.id ? { kind: "template", template: c.id } : c.wizard;
    if (!action) return [];
    return [{ id: `template ${c.label}`, label: c.label, group: "Insert", path: [], keys: "", summary: "Template", words: ["template", "insert", ...c.label.toLowerCase().split(/\s+/)], action }];
  });
}
