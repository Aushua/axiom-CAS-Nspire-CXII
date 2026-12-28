// SPDX-License-Identifier: GPL-3.0-or-later
/** The colours the Attributes dialogs offer (Graphs' functions, Geometry's objects), by the names they list. */
import { palette } from "@/shared/lib/tokens";
import type { GraphsPage } from "../state/document";

export const NAMED_COLOURS: Record<string, string> = {
  Blue: palette.casF1,
  Red: palette.casF2,
  Green: palette.casF3,
  Orange: palette.casF4,
  Purple: palette.casF5,
  Teal: palette.casF6,
  Black: palette.casInk,
  Brown: palette.casF7,
};

/** The handheld's order, f1 to f7 and round again, Purple for its magenta (read off a real CX II CAS, f1 to f13). */
const ORDER = ["Blue", "Red", "Black", "Purple", "Green", "Orange", "Brown"];
/** The order pages had before `numbered`, which they keep. */
const EARLIER = ["Blue", "Red", "Green", "Orange", "Purple", "Teal"];

/**
 * A graph's colour by its own number: u1, r1 and p1 are blue and u3 black
 * beside any f1 (checked on a real CX II CAS). A new sequence or custom plot
 * keeps it with the entry, for a page saved before `numbered`.
 */
export const numberColour = (n: number): string => ORDER[(n - 1) % ORDER.length]!;

/**
 * A differential equation's solution: the handheld keeps four colours for each
 * one's four solutions, y1's from the seventh on, so y1 is brown and y2
 * magenta (checked on a real CX II CAS).
 */
export const solutionColour = (n: number): string => numberColour(4 * n + 3);

/** A graph's colour while none is chosen for it, by name. */
export function autoColour(p: GraphsPage, kind: "fn" | "rel" | "par" | "polar" | "de" | "seq" | "custom" | "scatter", n: number): string {
  if (p.numbered) return kind === "de" ? solutionColour(n) : numberColour(n);
  // Before, each kind took the colours after those of the kinds ahead of it.
  const rel = p.functions.length;
  const par = rel + (p.relations?.length ?? 0);
  const de = par + (p.parametrics?.length ?? 0);
  const before = {
    fn: 0,
    scatter: 0,
    custom: 4,
    rel,
    par,
    polar: par + (p.parametrics ?? []).filter((c) => !c.polar).length,
    de,
    seq: de + (p.des?.length ?? 0),
  }[kind];
  return EARLIER[(before + n - 1) % EARLIER.length]!;
}

/** The Colour field's choices: Auto (the default) first. */
export const COLOUR_OPTIONS = ["Auto", ...Object.keys(NAMED_COLOURS)];

/** Line Weight as a multiple of the usual width, and Line Style as a dash pattern (px). */
export const weightFactor = (w?: string) => (w === "Thin" ? 0.6 : w === "Thick" ? 1.9 : 1);
export const dashPattern = (s?: string): number[] => (s === "Dotted" ? [1.5, 4] : s === "Dashed" ? [8, 5] : []);

/**
 * Set Conditions' colour numbers, 1 to 15, in the order its Colors… list
 * shows them: an expression's value picks the colour.
 */
export const CONDITION_COLOURS = [
  "#000080", "#0000ff", "#3399ff", "#008000", "#993300",
  "#ff00ff", "#ff0000", "#ff9933", "#ffff00", "#ffffff",
  "#e0e0e0", "#c0c0c0", "#808080", "#555555", "#000000",
];
/** The colour a condition's value names, or undefined outside 1–15. */
export const conditionColour = (v: number): string | undefined => (Number.isFinite(v) ? CONDITION_COLOURS[Math.round(v) - 1] : undefined);
