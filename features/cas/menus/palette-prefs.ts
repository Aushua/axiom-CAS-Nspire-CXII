// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The command palette's own settings, kept in this browser (`pref("palettePrefs")`):
 * a command's alias, the keys recorded to run it, and the commands hidden from
 * the list. The ids are the palette's (menus/command-list.ts, cas-app.tsx), so an
 * alias survives a reload but a command that goes away leaves an entry nothing
 * uses; the palette simply never shows it.
 */
import { pref } from "../state/persist";

export type PalettePrefs = {
  /** The word typed to find a command, shown beside it. */
  aliases: Record<string, string>;
  /** The key combination that runs a command, as extend.ts's comboOf writes it ("Alt+Shift+F"). */
  hotkeys: Record<string, string>;
  /** Ids left out of the palette's list; Manage shows them. */
  hidden: string[];
};

export const NO_PALETTE_PREFS: PalettePrefs = { aliases: {}, hotkeys: {}, hidden: [] };

/** Junk in storage (an older shape, or another app's key) reads as no setting, not as a crash. */
const entries = (v: unknown): Record<string, string> =>
  v && typeof v === "object" && !Array.isArray(v)
    ? Object.fromEntries(Object.entries(v).filter(([id, s]) => id && typeof s === "string" && s.trim() !== ""))
    : {};

export function parsePalettePrefs(v: unknown): PalettePrefs {
  if (!v || typeof v !== "object" || Array.isArray(v)) return NO_PALETTE_PREFS;
  const p = v as Partial<Record<keyof PalettePrefs, unknown>>;
  return {
    aliases: entries(p.aliases),
    hotkeys: entries(p.hotkeys),
    hidden: Array.isArray(p.hidden) ? [...new Set(p.hidden.filter((id): id is string => typeof id === "string" && id !== ""))] : [],
  };
}

export const loadPalettePrefs = () => parsePalettePrefs(pref<unknown>("palettePrefs", null));

/** The setting with one change, ready to save. An empty alias or combination takes it away. */
export function withAlias(p: PalettePrefs, id: string, alias: string | null): PalettePrefs {
  const { [id]: _, ...rest } = p.aliases;
  const text = alias?.trim() ?? "";
  return { ...p, aliases: text ? { ...rest, [id]: text } : rest };
}

export function withHotkey(p: PalettePrefs, id: string, combo: string | null): PalettePrefs {
  const { [id]: _, ...rest } = p.hotkeys;
  return { ...p, hotkeys: combo ? { ...rest, [id]: combo } : rest };
}

export function withHidden(p: PalettePrefs, id: string, hidden: boolean): PalettePrefs {
  const has = p.hidden.includes(id);
  if (hidden === has) return p;
  return { ...p, hidden: hidden ? [...p.hidden, id] : p.hidden.filter((x) => x !== id) };
}

/** The command a combination runs, or undefined. */
export function commandForCombo(p: PalettePrefs, combo: string): string | undefined {
  return Object.entries(p.hotkeys).find(([, c]) => c === combo)?.[0];
}
