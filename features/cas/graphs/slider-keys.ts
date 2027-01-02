// SPDX-License-Identifier: GPL-3.0-or-later
/** The selected slider on a Graphs page: its ctrl menu, and what the keys do to it. */
import type { Key } from "../keys";
import { app, na, type Menu } from "../menus/types";
import type { GraphsPage, Slider } from "../state/document";
import { sliderPlace, sliderStep, snap } from "./sliders";

/** The selected slider, while nothing else has the keys (the entry line, a tool). */
export function pickedSlider(p: GraphsPage): Slider | undefined {
  return p.editing === null && !p.tool ? p.sliders?.find((s) => s.name === p.pickSlider) : undefined;
}

export const unpickSlider = (p: GraphsPage): GraphsPage =>
  p.pickSlider === undefined ? p : { ...p, pickSlider: undefined, moveSlider: undefined };

/** The handheld's order. 3D Graphing has no Move by pointer yet, so it's greyed there. */
export function sliderMenu(s: Slider, threeD: boolean): Menu {
  return [
    threeD ? na("Move", "sliders can't be moved in 3D Graphing yet") : app("Move", "gslider:move"),
    app("Settings...", "gslider:settings"),
    app(s.minimized ? "Maximise" : "Minimise", "gslider:minimize"),
    app(s.animating ? "Stop Animate" : "Animate", "gslider:animate"),
    app("Delete", "gslider:delete"),
  ];
}

export type SliderKeyResult =
  /** A new value from the arrows. */
  | { value: number }
  /** The page changed (moved, put down, unselected). */
  | { page: GraphsPage };

const DIRS = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] } as const;

/** What a key does with a slider selected; null leaves it to the graph. */
export function sliderKey(p: GraphsPage, key: Key): SliderKeyResult | null {
  const s = pickedSlider(p);
  if (!s) return null;
  if (key.k === "left" || key.k === "right" || key.k === "up" || key.k === "down") {
    const [dx, dy] = DIRS[key.k];
    if (!p.moveSlider) return { value: snap(s, s.value + (dx - dy) * sliderStep(s)) };
    const index = p.sliders!.indexOf(s);
    const at = sliderPlace(s, index);
    const clamp = (v: number) => Math.min(0.9, Math.max(0, v));
    const to = { x: clamp(at.x + dx * 0.02), y: clamp(at.y + dy * 0.025) };
    return { page: { ...p, sliders: p.sliders!.map((x) => (x === s ? { ...x, at: to } : x)) } };
  }
  if (key.k === "enter" || key.k === "esc") return { page: p.moveSlider ? { ...p, moveSlider: undefined } : unpickSlider(p) };
  return null;
}
