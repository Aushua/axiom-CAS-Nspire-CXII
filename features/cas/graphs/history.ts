// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The entry line's History Menu, as the handheld's: the page's own graphs of
 * the kind being typed (f3, f4, f5; or z1, z2), each in its colour. Picking
 * one puts it in the entry line.
 */
import type { GraphsPage } from "../state/document";
import type { Menu } from "../menus/types";
import { autoColour, NAMED_COLOURS } from "./colours";
import { openDE, openEntry, openParametric, openPolar, openPSurface, openRelation, openScatter, openSequence, openSurface } from "./graph-keys";
import { defaultFill } from "./view3d";

type Past = { n: number; label: string; colour?: string };

const drawn = (p: GraphsPage, kind: Parameters<typeof autoColour>[1], n: number, own?: string) =>
  (own && (NAMED_COLOURS[own] ?? (own.startsWith("#") ? own : undefined))) || NAMED_COLOURS[autoColour(p, kind, n)];

/** The page's graphs of the entry line's kind, in number order. */
export function historyList(p: GraphsPage): Past[] {
  const list = ((): Past[] => {
    switch (p.entryKind) {
      case "rel":
        return (p.relations ?? []).map((r) => ({ n: r.n, label: `rel${r.n}`, colour: drawn(p, "rel", r.n, r.colour) }));
      case "par": {
        const polar = Boolean(p.parDraft?.polar);
        return (p.parametrics ?? []).filter((c) => Boolean(c.polar) === polar).map((c) => ({ n: c.n, label: `${polar ? "r" : "x"}${c.n}`, colour: drawn(p, polar ? "polar" : "par", c.n, c.colour) }));
      }
      case "de":
        return (p.des ?? []).map((d) => ({ n: d.n, label: `d${d.n}`, colour: drawn(p, "de", d.n, d.colour) }));
      case "seq":
        return (p.sequences ?? []).map((s) => ({ n: s.n, label: `u${s.n}`, colour: drawn(p, "seq", s.n, s.colour) }));
      case "scatter":
        return (p.scatters ?? []).map((s) => ({ n: s.n, label: `s${s.n}`, colour: drawn(p, "scatter", s.n) }));
      case "z":
        return (p.surfaces ?? []).map((s) => ({ n: s.n, label: `z${s.n}`, colour: s.look?.fill ?? defaultFill(`z${s.n}`) }));
      case "zp":
        return (p.psurfaces ?? []).map((s) => ({ n: s.n, label: `xp${s.n}`, colour: s.look?.fill ?? defaultFill(`xp${s.n}`) }));
      default:
        return p.functions.map((f) => ({ n: f.n, label: `f${f.n}`, colour: drawn(p, "fn", f.n, f.attrs?.colour) }));
    }
  })();
  return list.sort((a, b) => a.n - b.n);
}

/** The menu, and the row to start on: the graph in the entry line. */
export function historyMenu(p: GraphsPage): { menu: Menu; at: number } {
  const list = historyList(p);
  if (!list.length) return { menu: [{ label: "(none yet)", corner: true }], at: 0 };
  return {
    menu: list.map((g) => ({ label: g.label, colour: g.colour, corner: true, action: { kind: "app", id: `history:${g.n}` } })),
    at: Math.max(0, list.findIndex((g) => g.n === p.editing)),
  };
}

/** The entry line on graph n of the kind it's on now. */
export function openFromHistory(p: GraphsPage, n: number): GraphsPage {
  if (p.editing === null) return p;
  switch (p.entryKind) {
    case "rel":
      return openRelation(p, n);
    case "par":
      return p.parDraft?.polar ? openPolar(p, false, n) : openParametric(p, false, n);
    case "de":
      return openDE(p, n);
    case "seq":
      return openSequence(p, n);
    case "scatter":
      return openScatter(p, n);
    case "z":
      return openSurface(p, n);
    case "zp":
      return openPSurface(p, n);
    default:
      return openEntry(p, n);
  }
}
