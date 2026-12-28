// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { palette } from "@/shared/lib/tokens";
import { mathStack } from "../math/font";
import type { Highlight } from "../screen/highlights";
import type { Key } from "../keys";
import { FlagBadge, flagHex } from "../screen/flag";
import { PagePicture } from "../screen/page-picture";
import { conditionColour, dashPattern, NAMED_COLOURS, weightFactor } from "../graphs/colours";
import { SliderMenu } from "../graphs/graphs-app";
import { recogniseShape } from "../graphs/mathdraw";
import { autoScale, endNumber, type GraphWindow } from "../graphs/model";
import { SliderView } from "../graphs/sliders";
import type { GeoMode, GeometryPage, GraphsPage } from "../state/document";
import type { GeoUnder } from "./geometry-menu";
import { analyticFrame, click, geoAngleOf, graphAngleOf, inFrame, inOwnUnits, windowUnits, labelNewPoints, nextId, prompt, redefinable, redefinePoint, remove, resolve, settled, TOOL_NAMES, type AnalyticFrame, type GeoObj, type GeoTool, type Pt, type Shape } from "./model";
import { evalNumber, freeNames, type AngleUnit } from "./numeric";

/** A new page's plane: 32 cm across, 1 cm to 10 of the handheld's 320 pixels (a 5 cm circle is 100 pixels across; checked on a real CX II CAS). */
export const VIEW = { x: 0, y: 0, w: 32 };
/** One zoom step (the + and − keys, and the menu). */
const ZOOM = 1.25;
/** The pointer picks what's within this many pixels. */
const NEAR = 9;
const PICK = "#1f6fd1";
/** The tools whose new points Automatically label points leaves unnamed (all but the hyperbola, the conic by five points and the directed angle checked on a real CX II CAS). */
const UNNAMED = new Set<GeoTool>(["line", "ray", "circle", "arc", "ellipse", "parabola", "hyperbola", "conic5", "midpoint", "angle", "dangle"]);

/** Zoom by f (above 1: out) keeping the point `about` where it is on screen (the centre if not given). */
export function zoomed(p: GeometryPage, f: number, about?: Pt): GeometryPage {
  const v = p.view ?? VIEW;
  const w = Math.min(500, Math.max(1, v.w * f));
  const c = about ?? v;
  return { ...p, view: { x: c.x - (c.x - v.x) * (w / v.w), y: c.y - (c.y - v.y) * (w / v.w), w } };
}

/**
 * View ▸ Show Analytic Window: the page as Graphs in its Plane Geometry view, the analytic window showing
 * Window Settings' range and the entry line open, its construction, texts and sliders kept. From then on
 * its menu is Graphs', as the handheld's is (checked on a real CX II CAS). g is a new Graphs page.
 */
export function withAnalyticWindow(page: GeometryPage, g: GraphsPage): GraphsPage {
  return {
    ...g,
    id: page.id,
    problem: page.problem,
    view: "plane",
    axes: true,
    grid: page.gsettings?.grid ?? "none",
    ...(page.window ? { window: page.window, userWindow: page.window } : {}),
    hideAnalytic: false,
    geo: { objects: inOwnUnits(page.objects).objs, tool: null, sel: null, ...(page.traced ? { traced: page.traced } : {}), ...(page.pinned ? { pinned: page.pinned } : {}) },
    ...(page.texts ? { texts: page.texts } : {}),
    ...(page.sliders ? { sliders: page.sliders } : {}),
    ...(page.gsettings ? { gsettings: page.gsettings } : {}),
    ...(page.pathSeconds ? { pathSeconds: page.pathSeconds } : {}),
    ...(page.hideScale ? { hideScale: true } : {}),
    ...(page.hideGuides ? { hideGuides: true } : {}),
  };
}

/**
 * Window Settings on the analytic window. An opened file's stays where it is on the page and its units
 * change, so what's in it keeps its coordinates and moves; the origin, which the plane is measured from,
 * goes with the axes.
 */
export function withWindow(p: GeometryPage, window: GraphWindow): GeometryPage {
  if (!p.unit || !p.window) return { ...p, window };
  const [w, u] = [p.window, p.unit];
  const unit = { x: (u.x * (window.xmax - window.xmin)) / (w.xmax - w.xmin), y: (u.y * (window.ymax - window.ymin)) / (w.ymax - w.ymin) };
  const origin = { x: w.xmin / u.x - window.xmin / unit.x, y: w.ymin / u.y - window.ymin / unit.y };
  const from = (q: Pt): Pt => ({ x: q.x - origin.x, y: q.y - origin.y });
  const inside = windowUnits(p.objects);
  const moved = (o: GeoObj, q: Pt): Pt => (inside.has(o.id) ? { x: (q.x * u.x) / unit.x, y: (q.y * u.y) / unit.y } : from(q));
  return {
    ...p,
    unit,
    // Auto in its small frame is a step twice as far as across a whole page (checked on a real CX II CAS).
    window: { ...window, xscl: autoScale(2 * window.xmin, 2 * window.xmax), yscl: autoScale(2 * window.ymin, 2 * window.ymax, "y"), fixed: undefined },
    view: { ...(p.view ?? VIEW), ...from(p.view ?? VIEW) },
    ...(p.userView ? { userView: { ...p.userView, ...from(p.userView) } } : {}),
    objects: p.objects.map((o) =>
      o.kind === "point" ? { ...o, ...moved(o, o), ...(o.unit ? { unit } : {}) } : (o.kind === "measure" || o.kind === "calc") && o.at ? { ...o, at: moved(o, o.at) } : o,
    ),
    ...(p.texts ? { texts: p.texts.map((t) => ({ ...t, ...from(t) })) } : {}),
  };
}

/**
 * Zoom – Square: an opened file's analytic window is made square, its y range scaled about 0 to x's units and its
 * place on the page kept (−3…8 becomes −4.5…12, checked on a real CX II CAS). The page itself always is.
 */
export function squared(p: GeometryPage): GeometryPage {
  if (!p.analytic || !p.unit || !p.window) return p;
  const k = p.unit.x / p.unit.y;
  return withWindow(p, { ...p.window, ymin: p.window.ymin * k, ymax: p.window.ymax * k });
}

/** The grid's spacing for a view w cm across: the smallest 1, 2 or 5 × 10ⁿ cm giving at most 25 squares (2 cm at the standard 32). */
export function gridStep(w: number): number {
  for (let n = -2; n < 4; n++) for (const m of [1, 2, 5]) if (m * 10 ** n >= w / 25) return m * 10 ** n;
  return 10000;
}

/** Keys on a Geometry page: Esc drops the tool (then the selection), Del deletes the selected object, arrows nudge a selected point, + and − zoom. */
export function geometryKey(p: GeometryPage, key: Key): GeometryPage | null {
  const mode = p.mode;
  // A label being typed in place: letters and digits go into it, Enter keeps it, Esc leaves it as it was.
  if (mode?.kind === "label") {
    if (key.k === "esc") return { ...p, mode: null };
    if (key.k === "enter") return labelled(p);
    if (key.k === "backspace" || key.k === "delete") return { ...p, mode: { ...mode, text: mode.text.slice(0, -1) } };
    if (key.k === "char") return { ...p, mode: { ...mode, text: mode.text + key.c } };
    return p;
  }
  if (key.k === "esc") {
    // Calculate and Redefine step back a pick before they end, as the tools do.
    if (mode?.kind === "redefine" && mode.id) return { ...p, mode: { kind: "redefine" } };
    if (mode?.kind === "calculate" && mode.expr !== undefined) return { ...p, mode: { kind: "calculate" } };
    if (mode) return { ...p, mode: null };
    return p.tool ? { ...p, tool: null } : p.multi?.length ? { ...p, multi: undefined } : p.sel ? { ...p, sel: null } : null;
  }
  if ((key.k === "delete" || key.k === "backspace") && p.multi?.length) return { ...p, objects: remove(p.objects, p.multi), multi: undefined, sel: null };
  // p: the Point tool, as Points & Lines ▸ Point shows.
  if (key.k === "char" && key.c === "p" && !p.tool && !mode) return { ...p, tool: { name: "point", picked: [] }, sel: null };
  if ((key.k === "delete" || key.k === "backspace") && p.sel) return { ...p, objects: remove(p.objects, [p.sel]), sel: null };
  if (key.k === "char" && key.c === "+") return zoomed(p, 1 / ZOOM);
  if (key.k === "char" && (key.c === "-" || key.c === "−")) return zoomed(p, ZOOM);
  const step = { left: [-0.1, 0], right: [0.1, 0], up: [0, 0.1], down: [0, -0.1] }[key.k as string];
  if (step && p.sel) {
    const at = p.objects.findIndex((o) => o.id === p.sel && o.kind === "point");
    const o = p.objects[at];
    if (o?.kind !== "point") return p;
    const objects = p.objects.slice();
    const to = keptIn(p, o, { x: o.x + step[0]!, y: o.y + step[1]! });
    objects[at] = { ...o, x: Number(to.x.toFixed(4)), y: Number(to.y.toFixed(4)) };
    return { ...p, objects };
  }
  return null;
}

/** Where a free point goes: one of the analytic window stays in its frame, as on the handheld. */
const keptIn = (p: GeometryPage, o: Extract<GeoObj, { kind: "point" }>, at: Pt): Pt => {
  const f = o.unit ? analyticFrame(p) : null;
  return f ? inFrame(f, at) : at;
};

/** The context menu's items on the selected object (or what Select ▸ Region took in), on a Geometry page or a Graphs page's construction. */
export const SELECTION_ACTION = /^geo(HideSel|Delete|LabelEdit|RedefineSel|TraceSel|Pin|Colour:.*|Measure:.*)$/;

const toggled = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((t) => t !== id) : [...(list ?? []), id]);

/** One of SELECTION_ACTION's items done to the page (unchanged when nothing is selected). */
export function selectionAction(p: GeometryPage, id: string): GeometryPage {
  const ids = p.multi?.length ? p.multi : p.sel ? [p.sel] : [];
  if (id === "geoDelete") return ids.length ? { ...p, objects: remove(p.objects, ids), multi: undefined, sel: null } : p;
  // Hide: the selection only (Hide/Show is the dialog for all of them).
  if (id === "geoHideSel") return ids.length ? { ...p, objects: p.objects.map((o) => (ids.includes(o.id) ? { ...o, hidden: true } : o)), sel: null, multi: undefined } : p;
  if (id.startsWith("geoColour:")) {
    // geoColour:line|fill:<hex> from Color ▸ (empty: back to the usual).
    const [what, hex = ""] = id.slice(10).split(":");
    const key = what === "fill" ? "fill" : "colour";
    return { ...p, objects: p.objects.map((o) => (ids.includes(o.id) ? { ...o, attrs: { ...o.attrs, [key]: hex || undefined } } : o)) };
  }
  // Pin with several selected pins them all (or, all pinned already, lets them all go).
  if (id === "geoPin" && ids.length > 1) {
    const all = ids.every((t) => p.pinned?.includes(t));
    const pinned = all ? (p.pinned ?? []).filter((t) => !ids.includes(t)) : [...new Set([...(p.pinned ?? []), ...ids])];
    return { ...p, pinned };
  }
  const sel = p.sel;
  if (!sel) return p;
  switch (id) {
    case "geoLabelEdit":
      return { ...p, tool: null, mode: { kind: "label", id: sel, text: p.objects.find((o) => o.id === sel)?.label ?? "" } };
    case "geoRedefineSel":
      return { ...p, tool: null, mode: { kind: "redefine", id: sel }, sel: null };
    case "geoTraceSel":
      return { ...p, traced: toggled(p.traced, sel) };
    case "geoPin":
      return { ...p, pinned: toggled(p.pinned, sel) };
  }
  // Measurement: the selected object's length (a circle's circumference, a polygon's perimeter) or area.
  const m: GeoObj = { id: nextId(p.objects, "measure"), kind: "measure", what: id.slice(11) as "length" | "area", of: [sel] };
  return { ...p, objects: [...p.objects, m], sel: m.id };
}

/** The label typed in place given to its object (an empty one takes the label away). */
export function labelled(p: GeometryPage): GeometryPage {
  if (p.mode?.kind !== "label") return p;
  const { id, text } = p.mode;
  const label = text.trim();
  return { ...p, mode: null, objects: p.objects.map((o) => (o.id === id ? { ...o, label: label || undefined } : o)) };
}

/** What the guide at the top left says in each mode, as the handheld's tool tips do. */
function modePrompt(m: GeoMode): string {
  switch (m.kind) {
    case "calculate": {
      if (m.expr === undefined) return "Select expression";
      const need = (m.names ?? []).find((n) => !(m.vars ?? {})[n]);
      return need ? `Select a ${need} (or press VAR)` : "Click to place the result";
    }
    case "redefine":
      return m.id ? "Click where the point goes: on a point, an object, or anywhere" : "Select a point to redefine";
    case "conditions":
      return "Select an object";
    case "trace":
      return "Select an object to trace";
    case "mathdraw":
      return "Draw a point, a line, a circle, a triangle or a rectangle";
    case "region":
      return "Drag a box around what to select";
    case "zoombox":
      return "Drag a box to zoom to";
    case "label":
      return "Type the label, then Enter";
  }
}

const MODE_NAMES: Record<GeoMode["kind"], string> = {
  calculate: "Calculate",
  redefine: "Redefine",
  conditions: "Set Conditions",
  trace: "Geometry Trace",
  mathdraw: "MathDraw",
  region: "Select Region",
  zoombox: "Zoom – Box",
  label: "Label",
};

/** What hovering over an object calls it, as the handheld names what's under the pointer: point A, segment, circle. */
const HOVER_NAMES: Record<string, string> = {
  point: "point",
  pointon: "point",
  intersection: "intersection point",
  midpoint: "midpoint",
  segment: "segment",
  line: "line",
  ray: "ray",
  vector: "vector",
  circle: "circle",
  compass: "circle",
  arc: "arc",
  conic: "conic",
  polygon: "polygon",
  rectangle: "rectangle",
  regpoly: "regular polygon",
  tangent: "tangent",
  perpendicular: "perpendicular",
  bisector: "perpendicular bisector",
  anglebisector: "angle bisector",
  locus: "locus",
  transform: "image",
  measure: "measurement",
  calc: "result",
};
const hoverName = (o: GeoObj | undefined): string => (o ? `${HOVER_NAMES[o.kind] ?? o.kind}${o.label ? ` ${o.label}` : ""}` : "");

/**
 * Geometry: points, lines, circles and polygons on a plane, built with the
 * menu's tools by pointing (a tool takes points, lines or shapes, and puts a
 * new point where there's nothing to pick). Free points drag, and everything
 * built on them follows; measurements update as they move. Dragging empty
 * space pans, the wheel zooms; with the grid shown, new and dragged points snap to it.
 */
export function GeometryApp({
  page,
  onChange,
  onError,
  onAsk,
  highlights = [],
  overlay,
  env,
  angle,
  onConditions,
  onSlider,
  onSliderTyped,
  onSliderAction,
  pointer,
  onCtxMenu,
}: {
  /** Kept up to date with what the pointer is over (unset once it leaves the page), for the ctrl menu, as the handheld's is for what's under its pointer. */
  pointer?: { current: GeoUnder | undefined };
  /** A right-click: the ctrl menu for what's under the pointer. */
  onCtxMenu?: () => void;
  /** The problem's variables the page's Calculate results and conditions use, as the shell last read them. */
  env?: Record<string, number>;
  /** The document's angle (rad, deg or grad), for a Geometry or Graphing Angle of Auto. */
  angle?: AngleUnit;
  /** Set Conditions picked an object: the shell opens Conditional Attributes for it. */
  onConditions?: (id: string) => void;
  onSlider?: (name: string, value: number, final: boolean) => void;
  onSliderTyped?: (name: string, text: string) => void;
  onSliderAction?: (name: string, action: string) => void;
  /**
   * Drawn over a Graphs page (its Geometry tools): see-through, no grid or axes of its own, the view the graph's.
   * h: how much of y the graph shows, so it follows both axes (without it, a unit up is as long as one across);
   * unit: what lengths are in; idle: no tool of the graph's is in use, so what's drawn is picked from as near as on a Geometry page; onZoom: the wheel turned over it, for the graph to zoom.
   */
  overlay?: { view: { x: number; y: number; w: number; h?: number }; unit: "cm" | "u"; idle?: boolean; onView: (v: { x: number; y: number; w: number }) => void; onZoom: (about: Pt, out: boolean) => void };
  page: GeometryPage;
  onChange: (fn: (p: GeometryPage) => GeometryPage) => void;
  onError: (message: string) => void;
  /** A Rotation or Dilation has its object and centre: ask for the number. */
  onAsk: (tool: GeoTool, picked: string[]) => void;
  /** The assistant's highlights on this page: a halo under each object it marked. */
  highlights?: Highlight[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [sliderMenu, setSliderMenu] = useState<{ name: string; x: number; y: number } | null>(null);
  const latest = useRef(overlay);
  latest.current = overlay;
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    // The wheel (and a trackpad pinch) zooms about the pointer. Not passive, so the page doesn't scroll too.
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const over = latest.current;
      if (over) {
        const v = over.view;
        const h = v.h ?? (v.w * r.height) / r.width;
        over.onZoom({ x: v.x + ((e.clientX - r.left) / r.width - 0.5) * v.w, y: v.y + (0.5 - (e.clientY - r.top) / r.height) * h }, e.deltaY > 0);
        return;
      }
      onChange((p) => {
        const v = p.view ?? VIEW;
        const k = r.width / v.w;
        const at = { x: v.x + (e.clientX - r.left - r.width / 2) / k, y: v.y + (r.height / 2 - (e.clientY - r.top)) / k };
        return zoomed(p, Math.exp(Math.max(-1, Math.min(1, e.deltaY * 0.002))), at);
      });
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      ro.disconnect();
      el.removeEventListener("wheel", wheel);
    };
  }, [onChange]);
  // Another page's pointer isn't on this one.
  useEffect(() => () => void (pointer && (pointer.current = undefined)), [page.id, pointer]);

  const settings = page.gsettings;
  const geoAngle = geoAngleOf(page, angle);
  const graphAngle = graphAngleOf(page, angle);
  // Sliders on the page set their variables here at once; the problem's others come from the shell.
  const vars = useMemo(() => ({ ...env, ...Object.fromEntries((page.sliders ?? []).map((sl) => [sl.name, sl.value])) }), [env, page.sliders]);
  const view = overlay?.view ?? page.view ?? VIEW;
  /** Pixels to a unit across and up: a graph's may differ. */
  const k = size.w / view.w;
  const ky = overlay?.view.h && size.h ? size.h / overlay.view.h : k;
  const aspect = k ? ky / k : 1;
  const unit = overlay?.unit;
  const geoEnv = useMemo(() => ({ vars, digits: settings?.digits, angle: geoAngle, graphAngle, unit, aspect }), [vars, settings?.digits, geoAngle, graphAngle, unit, aspect]);
  const all = useMemo(() => resolve(page.objects, geoEnv), [page.objects, geoEnv]);
  // Set Conditions: shown only while Show When holds, coloured by the colour expressions' numbers.
  const conds = useMemo(() => {
    const out = new Map<string, { hide?: boolean; line?: string; fill?: string }>();
    for (const o of page.objects) {
      if (!o.cond) continue;
      const val = (src?: string) => (src?.trim() ? evalNumber(src, vars, geoAngle) : NaN);
      const show = val(o.cond.show);
      out.set(o.id, { hide: o.cond.show?.trim() ? show === 0 : false, line: conditionColour(val(o.cond.line)), fill: conditionColour(val(o.cond.fill)) });
    }
    return out;
  }, [page.objects, vars, geoAngle]);
  // Geometry Trace: each traced object's earlier places, kept while the page is open (not saved, as on the handheld).
  // Each object's last place is remembered, so a render that changes nothing (StrictMode's second run) adds nothing.
  const trails = useRef<{ erased: number; shapes: Shape[]; last: Record<string, string> }>({ erased: 0, shapes: [], last: {} });
  if (trails.current.erased !== (page.traceErased ?? 0)) trails.current = { erased: page.traceErased ?? 0, shapes: [], last: {} };
  for (const id of page.traced ?? []) {
    const s = all.get(id);
    const key = s && JSON.stringify(s);
    if (!s || !key || trails.current.last[id] === key) continue;
    trails.current.last[id] = key;
    trails.current.shapes.push(s);
    if (trails.current.shapes.length > 400) trails.current.shapes.shift();
  }
  // Hidden objects are still worked out (others are built on them), but aren't drawn or picked.
  const shapes = useMemo(() => {
    // Hiding an opened file's analytic window hides what's in it, and a result worked out from it, as on the handheld.
    const away = new Set(page.unit && !page.analytic ? windowUnits(page.objects).keys() : []);
    if (away.size) for (const o of page.objects) if (o.kind === "calc" && Object.values(o.vars).some((v) => away.has(v))) away.add(o.id);
    const hidden = new Set(page.objects.flatMap((o) => (o.hidden || conds.get(o.id)?.hide || away.has(o.id) ? [o.id] : [])));
    return hidden.size ? new Map([...all].filter(([id]) => !hidden.has(id))) : all;
  }, [all, page.objects, conds, page.unit, page.analytic]);
  const byId = useMemo(() => new Map(page.objects.map((o) => [o.id, o] as const)), [page.objects]);
  /** A point's name on screen: its label. Automatically label points gives the ones drawn from then on theirs, as on the handheld (checked on a real CX II CAS). */
  const nameOf = (id: string) => byId.get(id)?.label;
  const attrsOf = useMemo(() => new Map(page.objects.flatMap((o) => (o.attrs ? [[o.id, o.attrs] as const] : []))), [page.objects]);
  const X = (x: number) => size.w / 2 + (x - view.x) * k;
  const Y = (y: number) => size.h / 2 - (y - view.y) * ky;
  const toWorld = (e: ReactPointerEvent): Pt => {
    const r = box.current!.getBoundingClientRect();
    return { x: view.x + (e.clientX - r.left - size.w / 2) / k, y: view.y + (size.h / 2 - (e.clientY - r.top)) / ky };
  };
  const frame = analyticFrame(page);
  /** What's on the page rather than in an opened file's analytic window: the part of it under the window is drawn grey, as on the handheld (checked on a real CX II CAS). */
  const inWindow = useMemo(() => windowUnits(page.objects), [page.objects]);
  const under = (id: string) => (frame && !inWindow.has(id) ? `url(#under${page.id})` : undefined);
  const step = gridStep(view.w);
  const snap = (p: Pt): Pt => (page.grid ? { x: Number((Math.round(p.x / step) * step).toFixed(4)), y: Number((Math.round(p.y / step) * step).toFixed(4)) } : p);
  const fs = Math.max(10, size.w * 0.032);
  /** An angle's arc radius, in pixels: the same at any zoom. */
  const arcR = fs * 1.8;

  /** Where a measurement's text goes, in pixels: an angle's just outside its arc. */
  const labelAt = (id: string, s: Extract<Shape, { t: "value" }>) => {
    // An angle's too stays where it was dragged, or where a file has it.
    const o = byId.get(id);
    if (!s.arc || (o?.kind === "measure" && o.at)) return { x: X(s.at.x), y: Y(s.at.y) };
    const mid = s.arc.from + s.arc.sweep / 2;
    const r = arcR + fs * 0.9;
    return { x: X(s.arc.c.x) + r * Math.cos(mid), y: Y(s.arc.c.y) - r * Math.sin(mid) + fs * 0.35 };
  };

  /** How far apart two places are on the screen, in pixels. */
  const apart = (p: Pt, q: Pt) => Math.hypot((p.x - q.x) * k, (p.y - q.y) * ky);
  /** How far a place is on the screen from the line through p and q (from p on, or only between them), in pixels. */
  const toLine = (p: Pt, q: Pt, bound: "segment" | "ray" | "line", at: Pt) => {
    const [dx, dy] = [(q.x - p.x) * k, (q.y - p.y) * ky];
    let t = ((at.x - p.x) * k * dx + (at.y - p.y) * ky * dy) / (dx * dx + dy * dy || 1);
    if (bound !== "line") t = Math.max(0, t);
    if (bound === "segment") t = Math.min(1, t);
    return apart({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }, at);
  };

  /** The object under the pointer: points first, then lines and circles, then the inside of a polygon. */
  const hitAt = (at: Pt, except?: string): string | null => {
    const px = (id: string, s: Shape): number => {
      if (s.t === "pt") return apart(s.p, at) - 3;
      if (s.t === "circle") {
        // How far off its edge, in radii, over how fast that changes in the pointer's direction: the same as the distance
        // on a true circle, and as good as it near an ellipse.
        const [rx, ry] = [s.r, s.ry ?? s.r];
        const [dx, dy] = [(at.x - s.c.x) / rx, (at.y - s.c.y) / ry];
        const d = Math.hypot(dx, dy);
        return Math.abs(d - 1) / (d ? Math.hypot(dx / d / (rx * k), dy / d / (ry * ky)) : 1 / Math.min(rx * k, ry * ky));
      }
      if (s.t === "line") return toLine(s.p, s.q, s.bound, at);
      if (s.t === "poly") {
        // Inside (even-odd), at a little less priority than its edges.
        let inside = false;
        let edge = Infinity;
        for (let i = 0, j = s.pts.length - 1; i < s.pts.length; j = i++) {
          const a = s.pts[i]!;
          const b = s.pts[j]!;
          edge = Math.min(edge, toLine(a, b, "segment", at));
          if (a.y > at.y !== b.y > at.y && at.x < ((b.x - a.x) * (at.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
        }
        return inside ? Math.min(edge, NEAR - 1) : edge;
      }
      if (s.t === "curve") {
        let best = Infinity;
        for (const piece of s.pieces)
          for (let i = 0; i + 1 < piece.length; i++) best = Math.min(best, toLine(piece[i]!, piece[i + 1]!, "segment", at));
        return best;
      }
      // A measurement's text, so it can be selected, stored or deleted.
      const l = labelAt(id, s);
      return Math.hypot(l.x - X(at.x), l.y - fs * 0.4 - Y(at.y)) - fs;
    };
    let best: string | null = null;
    let bestD = NEAR;
    for (const [id, s] of shapes) {
      if (id === except) continue;
      const d = px(id, s) - (s.t === "pt" ? 4 : 0);
      if (d < bestD) [best, bestD] = [id, d];
    }
    return best;
  };

  /** A text placed with Actions ▸ Text under the pointer (Calculate picks one), by its place in the list. */
  const textAt = (at: Pt): number | null => {
    const list = page.texts ?? [];
    for (let i = list.length - 1; i >= 0; i--) {
      const t = list[i]!;
      const [x, y] = [X(t.x), Y(t.y)];
      const w = t.text.length * fs * 0.55;
      if (X(at.x) >= x - 4 && X(at.x) <= x + w + 4 && Y(at.y) >= y - fs && Y(at.y) <= y + 4) return i;
    }
    return null;
  };

  /** An object's label under the pointer (a point's name, or a line's or shape's label), roughly by the box its text takes. */
  const labelAt2 = (at: Pt): string | null => {
    const list = [...shapes];
    for (const [id, s] of list) {
      if (s.t === "value") continue;
      const text = s.t === "pt" ? nameOf(id) : byId.get(id)?.label;
      if (text === undefined) continue;
      const half = (text.length * fs * 0.55) / 2 + 2;
      let cx: number;
      let cy: number;
      if (s.t === "pt") {
        const placed = byId.get(id)?.label !== undefined ? byId.get(id)?.labelAt : undefined;
        if (placed) [cx, cy] = [X(s.p.x + placed.x), Y(s.p.y + placed.y)];
        else {
          const n = nameSpot(s.p, list, aspect);
          const ax = X(s.p.x) + n.dx * fs * 0.55;
          const ay = Y(s.p.y) - n.dy * fs * 0.55;
          cx = n.anchor === "start" ? ax + half : n.anchor === "end" ? ax - half : ax;
          cy = n.baseline === "auto" ? ay - fs * 0.35 : n.baseline === "hanging" ? ay + fs * 0.35 : ay;
        }
      } else {
        const q = labelSpot(s, aspect);
        [cx, cy] = [X(q.x) + half, Y(q.y) - fs * 0.35];
      }
      if (Math.abs(X(at.x) - cx) <= half && Math.abs(Y(at.y) - cy) <= fs * 0.55) return id;
    }
    return null;
  };
  /** What's under the pointer, for the ctrl menu: a text, then an object (a point right under it first), then a label, else nothing. */
  const underAt = (at: Pt): GeoUnder => {
    const t = textAt(at);
    if (t !== null) return { text: t };
    const hit = hitAt(at);
    const sh = hit ? shapes.get(hit) : undefined;
    if (hit && sh?.t === "pt" && Math.hypot(X(sh.p.x) - X(at.x), Y(sh.p.y) - Y(at.y)) <= 6) return { obj: hit };
    const label = labelAt2(at);
    if (label) return { label };
    return hit ? { obj: hit } : { none: true };
  };

  const drag = useRef<{ point: string } | { value: string; from: Pt; at: Pt } | { pan: { x: number; y: number }; from: typeof view } | { box: true } | { stroke: [number, number][] } | null>(null);
  // MathDraw's stroke as it's drawn, and where Calculate's result will go.
  const [stroke, setStroke] = useState<[number, number][] | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  // The object under the pointer with no tool chosen: named beside the pointer, as the handheld does (point A, segment).
  const [hoverObj, setHoverObj] = useState<{ id: string; x: number; y: number } | null>(null);
  const tool = page.tool ?? null;
  const mode = page.mode ?? null;
  const marked = new Set([...(tool?.picked ?? []), ...(page.sel ? [page.sel] : []), ...(page.multi ?? []), ...(mode?.kind === "redefine" && mode.id ? [mode.id] : [])]);
  const stored = new Set(page.objects.flatMap((o) => (o.kind === "measure" && o.store ? [o.id] : [])));
  /** An object's stroke as its Attributes set it (a picked one is always the pick colour, and bolder). */
  /** A colour as Attributes names it (Blue …) or the context menu's Color ▸ gives it (a hex value). */
  const named = (c?: string) => (c ? (NAMED_COLOURS[c] ?? (c.startsWith("#") ? c : undefined)) : undefined);
  const ink = (id: string, base: string = palette.casInk) => (marked.has(id) ? PICK : (conds.get(id)?.line ?? named(attrsOf.get(id)?.colour) ?? base));
  /** A shape's inside: its Fill Color condition or colour, or the usual faint tint. */
  const fillOf = (id: string, plain: string) => (marked.has(id) ? "rgba(31,111,209,0.18)" : (conds.get(id)?.fill ?? attrsOf.get(id)?.fill ?? plain));
  const width = (id: string) => (marked.has(id) ? 2.5 : 1.3 * weightFactor(attrsOf.get(id)?.weight));
  const dash = (id: string) => dashPattern(attrsOf.get(id)?.style).join(" ") || undefined;

  /** Calculate's variables: the expression's names, but not the page's own sliders (their values are used as they are). */
  const calcNames = (expr: string) => freeNames(expr).filter((n) => !(page.sliders ?? []).some((sl) => sl.name === n));

  /**
   * MathDraw: the stroke built as the handheld builds it, with the tools a
   * student would use, its new points labelled. An end near a point uses
   * that point, and one on a line or circle is put on it.
   */
  const mathDraw = (pts: [number, number][]) => {
    const shape = recogniseShape(pts, (NEAR * 1.6) / k);
    if (!shape) return;
    const P = (q: [number, number]): Pt => ({ x: q[0], y: q[1] });
    let steps: { tool: GeoTool; at: Pt[] };
    if (shape.kind === "point") steps = { tool: "point", at: [P(shape.at)] };
    else if (shape.kind === "line") steps = { tool: "line", at: [P(shape.a), P(shape.b)] };
    else if (shape.kind === "circle") {
      // Through a point the stroke passed near, if any (the handheld snaps to it), else the circle's right.
      const near = pts.map(P).find((q) => { const h = hitAt(q); return h && shapes.get(h)?.t === "pt"; });
      const c = P(shape.centre);
      const th = near ? Math.atan2(near.y - c.y, near.x - c.x) : 0;
      steps = { tool: "circle", at: [c, { x: c.x + shape.r * Math.cos(th), y: c.y + shape.r * Math.sin(th) }] };
    } else {
      const cs = shape.corners.map(P);
      steps = cs.length === 3 ? { tool: "triangle", at: cs } : cs.length === 4 ? { tool: "rectangle", at: cs.slice(0, 3) } : { tool: "polygon", at: [...cs, cs[0]!] };
    }
    const hits = steps.at.map((q) => hitAt(q));
    onChange((p) => {
      // Drawn wholly in the analytic window, it's part of it.
      const f = analyticFrame(p);
      const frame = f && steps.at.every((q) => inFrame(f, q) === q) ? f : null;
      let objs = p.objects;
      let picked: string[] = [];
      steps.at.forEach((q, i) => {
        let hit = hits[i] ?? null;
        // The polygon closes on its first corner.
        if (steps.tool === "polygon" && i === steps.at.length - 1) hit = picked[0] ?? null;
        const on = hit ? resolve(objs).get(hit) : undefined;
        if (hit && on && on.t !== "pt" && on.t !== "value" && steps.tool !== "polygon") {
          // On a line or circle: a point on it, then that point.
          const r = click(objs, "pointon", [], hit, snap(q), frame);
          if (r?.built) [objs, hit] = [r.objs, r.built];
        }
        const r = click(objs, steps.tool, picked, hit, snap(q), frame);
        if (!r) return;
        objs = r.objs;
        picked = r.picked;
      });
      return { ...p, objects: labelNewPoints(p.objects, objs) };
    });
  };

  const lineEnds = (s: Extract<Shape, { t: "line" }>) => {
    // Far enough past the edge of what's shown, wherever the line starts (pixels over the line's own length on the screen).
    const far = (apart(s.p, view) + 2 * (size.w + size.h)) / apart(s.p, s.q);
    const u = { x: (s.q.x - s.p.x) * far, y: (s.q.y - s.p.y) * far };
    const from = s.bound === "line" ? { x: s.p.x - u.x, y: s.p.y - u.y } : s.p;
    const to = s.bound === "segment" ? s.q : { x: s.p.x + u.x, y: s.p.y + u.y };
    return { x1: X(from.x), y1: Y(from.y), x2: X(to.x), y2: Y(to.y) };
  };

  /** The assistant's highlights: each object's halo, and where its number goes (screen pixels). */
  const flags = highlights.flatMap((h) => {
    const s = h.target.kind === "object" ? shapes.get(h.target.id) : undefined;
    if (!s) return [];
    const colour = flagHex(h.tone);
    const halo = { fill: "none", stroke: colour, strokeOpacity: 0.35, strokeWidth: 9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
    switch (s.t) {
      case "pt":
        return [{ h, at: { x: X(s.p.x), y: Y(s.p.y) }, el: <circle cx={X(s.p.x)} cy={Y(s.p.y)} r={9} fill="none" stroke={colour} strokeWidth={2.5} /> }];
      case "line": {
        const ends = s.bound === "segment" ? { x1: X(s.p.x), y1: Y(s.p.y), x2: X(s.q.x), y2: Y(s.q.y) } : lineEnds(s);
        const mid = { x: X((s.p.x + s.q.x) / 2), y: Y((s.p.y + s.q.y) / 2) };
        return [{ h, at: mid, el: <line {...ends} {...halo} /> }];
      }
      case "circle":
        return [{ h, at: { x: X(s.c.x), y: Y(s.c.y) - (s.ry ?? s.r) * ky }, el: <ellipse cx={X(s.c.x)} cy={Y(s.c.y)} rx={s.r * k} ry={(s.ry ?? s.r) * ky} {...halo} /> }];
      case "poly": {
        const c = s.pts.reduce((m, p) => ({ x: m.x + p.x / s.pts.length, y: m.y + p.y / s.pts.length }), { x: 0, y: 0 });
        return [{ h, at: { x: X(c.x), y: Y(c.y) }, el: <polygon points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} {...halo} /> }];
      }
      case "value": {
        const l = labelAt(h.target.kind === "object" ? h.target.id : "", s);
        return [{ h, at: { x: l.x, y: l.y - fs * 0.8 }, el: <circle cx={l.x} cy={l.y - fs * 0.8} r={fs * 1.3} {...halo} strokeWidth={4} /> }];
      }
      case "curve": {
        const first = s.pieces[0]?.[0];
        if (!first) return [];
        return [{ h, at: { x: X(first.x), y: Y(first.y) }, el: <g>{s.pieces.map((piece, i) => <polyline key={i} points={piece.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} {...halo} />)}</g> }];
      }
    }
  });

  /** Grid lines in what's shown, as multiples of the step. */
  const span = (lo: number, hi: number) => {
    const out: number[] = [];
    for (let i = Math.ceil(lo / step); i <= Math.floor(hi / step); i++) out.push(Number((i * step).toFixed(6)));
    return out;
  };
  const xs = k ? span(view.x - size.w / 2 / k, view.x + size.w / 2 / k) : [];
  const ys = k ? span(view.y - size.h / 2 / ky, view.y + size.h / 2 / ky) : [];

  const arc = (s: Extract<Shape, { t: "value" }>) => {
    const a = s.arc!;
    const [cx, cy] = [X(a.c.x), Y(a.c.y)];
    const u1 = { x: Math.cos(a.from), y: -Math.sin(a.from) };
    const u2 = { x: Math.cos(a.from + a.sweep), y: -Math.sin(a.from + a.sweep) };
    // A right angle has an arc too, as on the handheld (checked on a real CX II CAS). Screen y runs down, so an anticlockwise turn draws clockwise.
    return `M ${cx + arcR * u1.x} ${cy + arcR * u1.y} A ${arcR} ${arcR} 0 ${Math.abs(a.sweep) > Math.PI ? 1 : 0} ${a.sweep > 0 ? 0 : 1} ${cx + arcR * u2.x} ${cy + arcR * u2.y}`;
  };

  return (
    <div className={overlay ? "pointer-events-none absolute inset-x-0 bottom-0 top-[0.6cqw] font-casui" : "absolute inset-0 bg-casScreen font-casui"} ref={box}>
      {page.image && !overlay && <PagePicture image={page.image} />}
      {size.w > 0 && (
        <svg
          width={size.w}
          height={size.h}
          // Over a graph with no tool chosen, only the construction's own objects take the pointer; the graph gets the rest.
          className={overlay && !tool && !mode ? "absolute inset-0 select-none [&>*]:pointer-events-auto" : "pointer-events-auto absolute inset-0 touch-none select-none"}
          style={{ cursor: tool || mode ? "crosshair" : drag.current && "pan" in drag.current ? "grabbing" : hoverObj ? "pointer" : "default" }}
          onPointerLeave={() => {
            setHoverObj(null);
            if (pointer) pointer.current = undefined;
          }}
          onContextMenu={(e) => {
            // A right-click is ctrl menu for what's under the pointer, as on the handheld.
            if (!onCtxMenu) return;
            e.preventDefault();
            if (pointer) pointer.current = tool || mode ? undefined : underAt(toWorld(e as unknown as ReactPointerEvent));
            onCtxMenu();
          }}
          role="img"
          aria-label={`Geometry: ${page.objects.length} objects${shapes.size < all.size ? ` (${all.size - shapes.size} hidden)` : ""}${tool ? `; ${TOOL_NAMES[tool.name]} tool` : ""}`}
          onPointerDown={(e) => {
            const raw = toWorld(e);
            const hit = hitAt(raw);
            const at = snap(raw);
            const capture = () => e.currentTarget.setPointerCapture(e.pointerId);
            if (mode?.kind === "label") {
              onChange(labelled);
              return;
            }
            if (mode?.kind === "mathdraw") {
              drag.current = { stroke: [[raw.x, raw.y]] };
              setStroke([[raw.x, raw.y]]);
              capture();
              return;
            }
            if (mode?.kind === "region" || mode?.kind === "zoombox") {
              drag.current = { box: true };
              onChange((p) => ({ ...p, mode: { kind: mode.kind, from: raw, to: raw } }));
              capture();
              return;
            }
            if (mode?.kind === "conditions") {
              if (hit) onConditions?.(hit);
              return;
            }
            if (mode?.kind === "trace") {
              // Geometry Trace as a tool: each object clicked starts leaving a trace (again stops it), as the handheld's does.
              if (hit) onChange((p) => ({ ...p, traced: toggled(p.traced, hit) }));
              return;
            }
            if (mode?.kind === "redefine") {
              if (!mode.id) {
                if (hit && redefinable(byId.get(hit))) onChange((p) => ({ ...p, mode: { kind: "redefine", id: hit }, sel: null }));
                else if (hit) onError("Error: Only a free point, or a point on an object, can be redefined");
                return;
              }
              const id = mode.id;
              const target = hitAt(raw, id);
              onChange((p) => ({ ...p, objects: redefinePoint(p.objects, id, target, at), mode: { kind: "redefine" } }));
              return;
            }
            if (mode?.kind === "calculate") {
              if (mode.expr === undefined) {
                const t = textAt(raw);
                if (t === null) return;
                const expr = page.texts![t]!.text;
                onChange((p) => ({ ...p, mode: { kind: "calculate", text: t, expr, names: calcNames(expr), vars: {} } }));
                return;
              }
              const need = (mode.names ?? []).find((n) => !(mode.vars ?? {})[n]);
              if (need) {
                const o = hit ? byId.get(hit) : undefined;
                if (hit && (o?.kind === "measure" || o?.kind === "calc")) onChange((p) => (p.mode?.kind === "calculate" ? { ...p, mode: { ...p.mode, vars: { ...p.mode.vars, [need]: hit } } } : p));
                return;
              }
              onChange((p) => {
                if (p.mode?.kind !== "calculate" || p.mode.expr === undefined) return p;
                const calc: GeoObj = { id: nextId(p.objects, "calc"), kind: "calc", expr: p.mode.expr, vars: p.mode.vars ?? {}, at: { x: Number(raw.x.toFixed(4)), y: Number(raw.y.toFixed(4)) } };
                return { ...p, objects: [...p.objects, calc], mode: { kind: "calculate" } };
              });
              return;
            }
            if (tool) {
              // Worked out from the latest page, so quick clicks each count (none sees a stale pick list).
              onChange((p) => {
                if (!p.tool) return p;
                const r = click(p.objects, p.tool.name, p.tool.picked, hit, at, analyticFrame(p));
                if (!r) return p;
                if (r.error) setTimeout(() => onError(`Error: ${r.error}`));
                const name = p.tool.name;
                if (r.ask) setTimeout(() => onAsk(name, r.ask!));
                // New points are named on screen when the settings say to label them.
                return { ...p, objects: p.gsettings?.labelPoints && !UNNAMED.has(name) ? labelNewPoints(p.objects, r.objs) : r.objs, tool: { name, picked: r.picked } };
              });
              return;
            }
            onChange((p) => ({ ...p, sel: hit, multi: undefined }));
            // The page's Pin holds everything still, the view included.
            if (page.pinAll) return;
            const o = hit ? byId.get(hit) : undefined;
            // A pinned point stays where it is.
            if (hit && !page.pinned?.includes(hit) && o?.kind === "point") drag.current = { point: hit };
            else if (hit && !page.pinned?.includes(hit) && (o?.kind === "calc" || o?.kind === "measure")) {
              // A result or a measurement moves where it's dragged; one still beside what it measures starts from where it's drawn.
              const s = shapes.get(hit);
              const l = s?.t === "value" ? labelAt(hit, s) : undefined;
              const from = o.at ?? (l ? { x: view.x + (l.x - size.w / 2) / k, y: view.y + (size.h / 2 - l.y) / ky } : raw);
              drag.current = { value: hit, from: raw, at: from };
            } else if (!hit) drag.current = { pan: { x: e.clientX, y: e.clientY }, from: view };
            if (drag.current) capture();
          }}
          onPointerMove={(e) => {
            const d = drag.current;
            const raw = toWorld(e);
            if (mode?.kind === "redefine" && mode.id && !d) {
              // The point follows the pointer until it's dropped, and what's built on it with it.
              const id = mode.id;
              const at = snap(raw);
              onChange((p) => ({ ...p, objects: redefinePoint(p.objects, id, null, at) }));
              return;
            }
            if (mode?.kind === "calculate" && mode.expr !== undefined) setHover(raw);
            if (!d) {
              const id = tool || mode ? null : hitAt(raw);
              setHoverObj(id ? { id, x: X(raw.x), y: Y(raw.y) } : null);
              if (pointer) pointer.current = tool || mode ? undefined : underAt(raw);
              return;
            }
            if (hoverObj) setHoverObj(null);
            if ("stroke" in d) {
              d.stroke.push([raw.x, raw.y]);
              setStroke([...d.stroke]);
              return;
            }
            if ("box" in d) {
              onChange((p) => (p.mode && (p.mode.kind === "region" || p.mode.kind === "zoombox") ? { ...p, mode: { ...p.mode, to: raw } } : p));
              return;
            }
            if ("pan" in d) {
              const v = { x: d.from.x - (e.clientX - d.pan.x) / k, y: d.from.y + (e.clientY - d.pan.y) / ky, w: d.from.w };
              if (overlay) overlay.onView(v);
              else onChange((p) => ({ ...p, view: v }));
              return;
            }
            if ("value" in d) {
              const to = { x: Number((d.at.x + raw.x - d.from.x).toFixed(4)), y: Number((d.at.y + raw.y - d.from.y).toFixed(4)) };
              onChange((p) => ({ ...p, objects: p.objects.map((o) => (o.id === d.value && (o.kind === "calc" || o.kind === "measure") ? { ...o, at: to } : o)) }));
              return;
            }
            const at = snap(raw);
            onChange((p) => ({ ...p, objects: settled(p.objects, geoEnv).map((o) => {
              if (o.id !== d.point || o.kind !== "point") return o;
              const to = keptIn(p, o, at);
              return { ...o, x: Number(to.x.toFixed(4)), y: Number(to.y.toFixed(4)) };
            }) }));
          }}
          onPointerUp={() => {
            const d = drag.current;
            drag.current = null;
            if (d && "stroke" in d) {
              setStroke(null);
              mathDraw(d.stroke);
            } else if (d && "box" in d && mode && (mode.kind === "region" || mode.kind === "zoombox")) {
              onChange((p) => {
                const m = p.mode;
                if (!m || (m.kind !== "region" && m.kind !== "zoombox") || !m.from || !m.to) return { ...p, mode: null };
                const [x0, x1] = [Math.min(m.from.x, m.to.x), Math.max(m.from.x, m.to.x)];
                const [y0, y1] = [Math.min(m.from.y, m.to.y), Math.max(m.from.y, m.to.y)];
                if (m.kind === "zoombox") {
                  if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) return { ...p, mode: null };
                  // The box fills the screen across or up, whichever it reaches first.
                  const w = Math.max(x1 - x0, ((y1 - y0) * size.w) / size.h);
                  return { ...p, mode: null, view: { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w } };
                }
                const inside = (q: Pt) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
                const ids = [...shapes].filter(([, sh]) => shapePoints(sh).every(inside)).map(([id]) => id);
                return { ...p, mode: null, multi: ids.length ? ids : undefined, sel: null };
              });
            }
          }}
        >
          {page.grid && (
            <g stroke={palette.casRule} strokeWidth={0.5}>
              {xs.map((t) => (
                <line key={`x${t}`} x1={X(t)} y1={0} x2={X(t)} y2={size.h} />
              ))}
              {ys.map((t) => (
                <line key={`y${t}`} x1={0} y1={Y(t)} x2={size.w} y2={Y(t)} />
              ))}
            </g>
          )}
          {page.axes && (
            <g stroke={palette.casInk} strokeWidth={1}>
              <line x1={0} y1={Y(0)} x2={size.w} y2={Y(0)} />
              <line x1={X(0)} y1={0} x2={X(0)} y2={size.h} />
              {xs.map((t) => (
                <line key={`x${t}`} x1={X(t)} y1={Y(0) - 3} x2={X(t)} y2={Y(0) + 3} />
              ))}
              {ys.map((t) => (
                <line key={`y${t}`} x1={X(0) - 3} y1={Y(t)} x2={X(0) + 3} y2={Y(t)} />
              ))}
            </g>
          )}
          {frame && !overlay && <WindowFrame frame={frame} page={page} X={X} Y={Y} k={k} fs={fs} />}
          {frame && (
            <mask id={`under${page.id}`} maskUnits="userSpaceOnUse" x={0} y={0} width={size.w} height={size.h}>
              <rect width={size.w} height={size.h} fill="#fff" />
              <rect x={X(frame.xmin)} y={Y(frame.ymax)} width={(frame.xmax - frame.xmin) * k} height={(frame.ymax - frame.ymin) * k} fill="#808080" />
            </mask>
          )}
          {page.analytic && !frame && !overlay && (
            // The analytic window: a frame from −6 to 6 across and −4 to 4 up (cm, so coordinates read the same
            // as everywhere on the plane), its axes numbered at each whole unit inside it.
            <g aria-label="Analytic window" fontSize={fs * 0.75} fill={palette.casLabel}>
              <clipPath id={`analytic${page.id}`}>
                <rect x={X(-6)} y={Y(4)} width={12 * k} height={8 * k} />
              </clipPath>
              <rect x={X(-6)} y={Y(4)} width={12 * k} height={8 * k} fill="none" stroke={palette.casInk} strokeWidth={1.2} />
              <g clipPath={`url(#analytic${page.id})`} stroke={palette.casInk} strokeWidth={1}>
                <line x1={X(-6)} y1={Y(0)} x2={X(6)} y2={Y(0)} />
                <line x1={X(0)} y1={Y(-4)} x2={X(0)} y2={Y(4)} />
                {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map((t) => (
                  <line key={`ax${t}`} x1={X(t)} y1={Y(0) - 3} x2={X(t)} y2={Y(0) + 3} />
                ))}
                {[-3, -2, -1, 1, 2, 3].map((t) => (
                  <line key={`ay${t}`} x1={X(0) - 3} y1={Y(t)} x2={X(0) + 3} y2={Y(t)} />
                ))}
              </g>
              {[-5, -4, -3, -2, -1, 1, 2, 3, 4, 5].map((t) => (
                <text key={`nx${t}`} x={X(t)} y={Y(0) + fs * 1.05} textAnchor="middle">
                  {String(t).replace("-", "−")}
                </text>
              ))}
              {[-3, -2, -1, 1, 2, 3].map((t) => (
                <text key={`ny${t}`} x={X(0) - fs * 0.4} y={Y(t) + fs * 0.25} textAnchor="end">
                  {String(t).replace("-", "−")}
                </text>
              ))}
            </g>
          )}
          {/* The assistant's highlights, under everything, so what they mark stays readable on top. */}
          {flags.map((f) => (
            <g key={`flag${f.h.n}`} aria-hidden>
              {f.el}
            </g>
          ))}
          {/* Geometry Trace: where traced objects have been, faint, under everything drawn now. */}
          {overlay?.idle && !tool && !mode && (
            // Unseen, and as wide as the pointer reaches (NEAR): the graph has the pointer everywhere else.
            <g aria-hidden fill="none" stroke="transparent" strokeWidth={2 * NEAR}>
              {[...shapes].map(([id, s]) =>
                s.t === "pt" ? <circle key={id} cx={X(s.p.x)} cy={Y(s.p.y)} r={NEAR / 2} />
                : s.t === "line" ? <line key={id} {...lineEnds(s)} />
                : s.t === "circle" ? <ellipse key={id} cx={X(s.c.x)} cy={Y(s.c.y)} rx={s.r * k} ry={(s.ry ?? s.r) * ky} />
                : s.t === "poly" ? <polygon key={id} points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />
                : s.t === "curve" ? s.pieces.map((piece, i) => <polyline key={`${id}${i}`} points={piece.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />)
                : null,
              )}
            </g>
          )}
          {trails.current.shapes.map((s, i) => (
            <g key={`trail${i}`} aria-hidden fill="none" stroke={palette.casLabel} strokeOpacity={0.45} strokeWidth={1}>
              {s.t === "pt" && <circle cx={X(s.p.x)} cy={Y(s.p.y)} r={2.5} fill={palette.casLabel} fillOpacity={0.45} stroke="none" />}
              {s.t === "line" && <line {...lineEnds(s)} />}
              {s.t === "circle" && <ellipse cx={X(s.c.x)} cy={Y(s.c.y)} rx={s.r * k} ry={(s.ry ?? s.r) * ky} />}
              {s.t === "poly" && <polygon points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />}
              {s.t === "curve" && s.pieces.map((piece, j) => <polyline key={j} points={piece.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />)}
            </g>
          ))}
          {/* Shapes under lines under points, so points stay on top to be picked. */}
          {[...shapes].map(([id, s]) =>
            s.t === "poly" ? (
              <polygon
                key={id}
                mask={under(id)}
                points={s.pts.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")}
                // Unfilled until the student gives it a fill, as on the handheld; transparent, not none, so a click inside still picks it.
                fill={fillOf(id, "transparent")}
                fillOpacity={(conds.get(id)?.fill || attrsOf.get(id)?.fill) && !marked.has(id) ? 0.55 : undefined}
                stroke={ink(id)}
                strokeWidth={width(id)}
                strokeDasharray={dash(id)}
                strokeLinejoin="round"
              />
            ) : s.t === "circle" ? (
              <ellipse key={id} mask={under(id)} cx={X(s.c.x)} cy={Y(s.c.y)} rx={s.r * k} ry={(s.ry ?? s.r) * ky} fill={conds.get(id)?.fill ?? attrsOf.get(id)?.fill ?? "none"} fillOpacity={0.55} stroke={ink(id)} strokeWidth={width(id)} strokeDasharray={dash(id)} />
            ) : s.t === "curve" ? (
              <g key={id} mask={under(id)} fill="none" stroke={ink(id)} strokeWidth={width(id)} strokeDasharray={dash(id)} strokeLinejoin="round">
                {s.pieces.map((piece, i) => (
                  <polyline key={i} points={piece.map((p) => `${X(p.x)},${Y(p.y)}`).join(" ")} />
                ))}
              </g>
            ) : null,
          )}
          {[...shapes].map(([id, s]) =>
            s.t === "line" ? (
              <g key={id} mask={under(id)}>
                <line {...lineEnds(s)} stroke={ink(id)} strokeWidth={width(id)} strokeDasharray={dash(id)} strokeLinecap="round" />
                {s.arrow && (() => {
                  // A vector's arrowhead at its end.
                  const [x2, y2] = [X(s.q.x), Y(s.q.y)];
                  const a = Math.atan2(y2 - Y(s.p.y), x2 - X(s.p.x));
                  const h = fs * 0.7;
                  return <path d={`M${x2} ${y2}L${x2 - h * Math.cos(a - 0.4)} ${y2 - h * Math.sin(a - 0.4)}L${x2 - h * Math.cos(a + 0.4)} ${y2 - h * Math.sin(a + 0.4)}Z`} fill={ink(id)} />;
                })()}
              </g>
            ) : null,
          )}
          {[...shapes].map(([id, s]) => {
            if (s.t !== "value") return null;
            const l = labelAt(id, s);
            const colour = ink(id); // Black, as the handheld writes its measurements.
            return (
              <g key={id} mask={under(id)}>
                {s.arc && <path d={arc(s)} fill="none" stroke={colour} strokeWidth={1.2} />}
                {/* A stored measurement is bold, as on the handheld. */}
                <text x={l.x} y={l.y - fs * 0.4} fontSize={fs} fontWeight={stored.has(id) ? 700 : undefined} textAnchor="middle" fill={colour} paintOrder="stroke" stroke={palette.casScreen} strokeWidth={3}>
                  {s.text}
                </text>
              </g>
            );
          })}
          {[...shapes].map(([id, s], _, all) => {
            if (s.t !== "pt") return null;
            const free = page.objects.some((o) => o.id === id && o.kind === "point");
            const name = nameSpot(s.p, all, aspect);
            const placed = byId.get(id)?.label !== undefined ? byId.get(id)?.labelAt : undefined;
            return (
              <g key={id} mask={under(id)}>
                <circle cx={X(s.p.x)} cy={Y(s.p.y)} r={marked.has(id) ? 5 : 3.5 * weightFactor(attrsOf.get(id)?.weight)} fill={marked.has(id) || free ? ink(id) : "#fff"} stroke={ink(id)} strokeWidth={1.3} />
                {nameOf(id) !== undefined && !(mode?.kind === "label" && mode.id === id) && (
                  // A label a file placed is drawn about its middle, beside the point as the handheld drew it.
                  <text
                    {...(placed ? { x: X(s.p.x + placed.x), y: Y(s.p.y + placed.y), textAnchor: "middle", dominantBaseline: "central" } : { x: X(s.p.x) + name.dx * fs * 0.55, y: Y(s.p.y) - name.dy * fs * 0.55, textAnchor: name.anchor, dominantBaseline: name.baseline })}
                    fontSize={fs} fontStyle="italic" fontFamily={mathStack()} fill={palette.casInk} paintOrder="stroke" stroke={palette.casScreen} strokeWidth={3}>
                    {nameOf(id)!.replace(/'/g, "′")}
                  </text>
                )}
              </g>
            );
          })}
          {/* Labels on lines, circles and shapes (a point's is beside it, above). */}
          {[...shapes].map(([id, s]) => {
            const label = byId.get(id)?.label;
            if (s.t === "pt" || s.t === "value" || label === undefined || (mode?.kind === "label" && mode.id === id)) return null;
            const at = labelSpot(s, aspect);
            return (
              <text key={`label${id}`} mask={under(id)} x={X(at.x)} y={Y(at.y)} fontSize={fs} fontStyle="italic" fontFamily={mathStack()} fill={palette.casInk} paintOrder="stroke" stroke={palette.casScreen} strokeWidth={3}>
                {label}
              </text>
            );
          })}
          {/* Label: what's being typed, in place, with its caret. */}
          {mode?.kind === "label" && shapes.get(mode.id) && (() => {
            const sh = shapes.get(mode.id)!;
            const at = sh.t === "pt" ? { x: X(sh.p.x) + fs * 0.35, y: Y(sh.p.y) - fs * 0.35 } : (() => { const q = labelSpot(sh, aspect); return { x: X(q.x), y: Y(q.y) }; })();
            const w = Math.max(fs * 1.4, mode.text.length * fs * 0.55 + fs * 0.6);
            return (
              <g aria-label={`Label: ${mode.text}`}>
                <rect x={at.x - 3} y={at.y - fs} width={w} height={fs * 1.3} fill={palette.casScreen} stroke={palette.casLabel} strokeWidth={1} />
                <text x={at.x} y={at.y} fontSize={fs} fontStyle="italic" fontFamily={mathStack()} fill={palette.casInk}>
                  {mode.text}
                  <tspan fill={palette.casSelect}>|</tspan>
                </text>
              </g>
            );
          })()}
          {/* MathDraw's stroke while it's drawn. */}
          {stroke && <polyline points={stroke.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ")} fill="none" stroke={PICK} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />}
          {/* Select ▸ Region's and Zoom – Box's box while it's dragged. */}
          {mode && (mode.kind === "region" || mode.kind === "zoombox") && mode.from && mode.to && (
            <rect
              x={Math.min(X(mode.from.x), X(mode.to.x))}
              y={Math.min(Y(mode.from.y), Y(mode.to.y))}
              width={Math.abs(X(mode.to.x) - X(mode.from.x))}
              height={Math.abs(Y(mode.to.y) - Y(mode.from.y))}
              fill="rgba(31,111,209,0.08)"
              stroke={PICK}
              strokeDasharray="4 3"
            />
          )}
          {/* Calculate: the result under the pointer until it's placed. */}
          {mode?.kind === "calculate" && mode.expr !== undefined && hover && !(mode.names ?? []).some((n) => !(mode.vars ?? {})[n]) && (
            <text x={X(hover.x)} y={Y(hover.y)} fontSize={fs} fill={palette.casLabel} paintOrder="stroke" stroke={palette.casScreen} strokeWidth={3}>
              {(() => {
                const probe = resolve([...page.objects, { id: "_calc", kind: "calc", expr: mode.expr, vars: mode.vars ?? {}, at: hover }], { vars, digits: settings?.digits, angle: geoAngle, graphAngle }).get("_calc");
                return probe?.t === "value" ? probe.text : "";
              })()}
            </text>
          )}
          {(page.texts ?? []).map((t, i) => (
            <text key={`text${i}`} x={X(t.x)} y={Y(t.y)} fontSize={fs} fill={mode?.kind === "calculate" && mode.text === i ? PICK : palette.casInk} paintOrder="stroke" stroke={palette.casScreen} strokeWidth={3}>
              {t.text}
            </text>
          ))}
        </svg>
      )}
      {hoverObj && size.w > 0 && (
        <div aria-hidden className="pointer-events-none absolute whitespace-nowrap text-casInk" style={{ left: hoverObj.x + fs * 0.6, top: hoverObj.y + fs * 0.4, fontSize: fs * 0.85 }}>
          {hoverName(page.objects.find((o) => o.id === hoverObj.id))}
        </div>
      )}
      {badgeSpots(flags.map((f) => ({ x: f.at.x + 6, y: f.at.y - 26 })), fs * 1.6).map((at, i) => (
        <FlagBadge key={`badge${flags[i]!.h.n}`} n={flags[i]!.h.n} tone={flags[i]!.h.tone} className="absolute" style={{ left: at.x, top: at.y }} />
      ))}
      {/* The scale at the top right, as the handheld shows it in Plane Geometry: a bar 1 cm long at this zoom. */}
      {!overlay && !page.hideScale && size.w > 0 && (
        <div aria-hidden className="pointer-events-none absolute top-[1.4cqw] right-[2cqw] flex flex-col items-center text-[2.8cqw] text-casInk">
          <span className="h-[0.8cqw] border-x border-b border-casInk" style={{ width: `${k}px` }} />
          <span className="italic">1 cm</span>
        </div>
      )}
      {/* Insert Slider: the page's sliders, for its Calculate results and conditions (and the problem's other pages). */}
      {!overlay &&
        (page.sliders ?? []).map((sl, i) => (
          <SliderView
            key={sl.name}
            slider={sl}
            index={i}
            fs={fs}
            size={size}
            active={false}
            onValue={(v, final) => onSlider?.(sl.name, v, final)}
            onTyped={(text) => onSliderTyped?.(sl.name, text)}
            onMenu={(x, y) => {
              const r = box.current!.getBoundingClientRect();
              setSliderMenu({ name: sl.name, x: x - r.left, y: y - r.top });
            }}
          />
        ))}
      {sliderMenu && (
        <SliderMenu
          slider={page.sliders?.find((sl) => sl.name === sliderMenu.name)}
          at={sliderMenu}
          fs={fs}
          without={["move", "animate"]}
          onPick={(action) => {
            setSliderMenu(null);
            onSliderAction?.(sliderMenu.name, action);
          }}
          onClose={() => setSliderMenu(null)}
        />
      )}
      {mode && mode.kind !== "label" && !page.hideGuides && (
        <div className="pointer-events-none absolute top-[1.5cqw] left-[1.5cqw] rounded-[0.8cqw] bg-white/90 px-[1.6cqw] py-[0.6cqw] text-[3.3cqw] text-casLabel shadow-sm">
          <b className="font-semibold text-casInk">{MODE_NAMES[mode.kind]}</b> · {modePrompt(mode)}
        </div>
      )}
      {tool && !page.hideGuides && (
        <div className="pointer-events-none absolute top-[1.5cqw] left-[1.5cqw] rounded-[0.8cqw] bg-white/90 px-[1.6cqw] py-[0.6cqw] text-[3.3cqw] text-casLabel shadow-sm">
          <b className="font-semibold text-casInk">{TOOL_NAMES[tool.name]}</b> · {prompt(tool.name, tool.picked, shapes)}
        </div>
      )}
      {!overlay && !page.objects.length && !tool && !mode && !page.sliders?.length && !page.hideGuides && (
        <p className="pointer-events-none absolute inset-x-0 bottom-[3cqw] text-center text-[3.3cqw] text-casLabel">Press menu for Points &amp; Lines, Shapes and Construction</p>
      )}
    </div>
  );
}

/**
 * An opened file's analytic window, as the handheld draws it: a box round its two axes, a tick at every
 * scale step, the first one numbered and the range's ends beside the axes' ends (Hide Axes End Values hides both), and its grid.
 */
function WindowFrame({ frame: f, page, X, Y, k, fs }: { frame: AnalyticFrame; page: GeometryPage; X: (x: number) => number; Y: (y: number) => number; k: number; fs: number }) {
  const w = page.window!;
  const size = fs * 0.75;
  // The steps between a range's ends, in cm; none where they'd run together.
  const steps = (lo: number, hi: number, scl: number, unit: number) => {
    const out: number[] = [];
    if (scl > 0 && (scl / unit) * k >= 3) for (let i = Math.floor(lo / scl) + 1; i * scl < hi; i++) if (i) out.push((i * scl) / unit);
    return out;
  };
  const xs = steps(w.xmin, w.xmax, w.xscl, f.unit.x);
  const ys = steps(w.ymin, w.ymax, w.yscl, f.unit.y);
  const shown = (v: number) => endNumber(v).replace(/-/g, "−");
  const [left, right, top, bottom] = [X(f.xmin), X(f.xmax), Y(f.ymax), Y(f.ymin)];
  const across = f.ymin <= 0 && f.ymax >= 0;
  const up = f.xmin <= 0 && f.xmax >= 0;
  const grid = page.gsettings?.grid;
  const a = fs * 0.35;
  return (
    <g aria-label="Analytic window" fontSize={size} fill={palette.casInk}>
      <g stroke={palette.casRule} strokeWidth={0.5}>
        {grid === "line" && xs.map((x) => <line key={`x${x}`} x1={X(x)} y1={top} x2={X(x)} y2={bottom} />)}
        {grid === "line" && ys.map((y) => <line key={`y${y}`} x1={left} y1={Y(y)} x2={right} y2={Y(y)} />)}
      </g>
      {grid === "dot" && xs.flatMap((x) => ys.map((y) => <circle key={`${x} ${y}`} cx={X(x)} cy={Y(y)} r={0.8} fill={palette.casLabel} />))}
      <rect x={left} y={top} width={right - left} height={bottom - top} fill="none" stroke={palette.casInk} strokeWidth={1.2} />
      {across && (
        <>
          <line x1={left} y1={Y(0)} x2={right} y2={Y(0)} stroke={palette.casInk} />
          <path d={`M${right} ${Y(0)}l${-a * 1.5} ${-a}v${2 * a}Z`} />
          {xs.map((x) => (
            <line key={x} x1={X(x)} y1={Y(0) - 3} x2={X(x)} y2={Y(0) + 3} stroke={palette.casInk} />
          ))}
          <text x={right - a} y={Y(0) - size * 0.7} textAnchor="end" fontStyle="italic" fontFamily={mathStack()}>
            x
          </text>
          {up && !page.hideEndValues && w.xscl < w.xmax && (
            <text x={X(w.xscl / f.unit.x)} y={Y(0) + size * 1.2} textAnchor="middle">
              {shown(w.xscl)}
            </text>
          )}
          {!page.hideEndValues && (
            <>
              <text x={right - 2} y={Y(0) + size * 1.2} textAnchor="end">
                {shown(w.xmax)}
              </text>
              <text x={left + 2} y={Y(0) + size * 1.2}>
                {shown(w.xmin)}
              </text>
            </>
          )}
        </>
      )}
      {up && (
        <>
          <line x1={X(0)} y1={top} x2={X(0)} y2={bottom} stroke={palette.casInk} />
          <path d={`M${X(0)} ${top}l${-a} ${a * 1.5}h${2 * a}Z`} />
          {ys.map((y) => (
            <line key={y} x1={X(0) - 3} y1={Y(y)} x2={X(0) + 3} y2={Y(y)} stroke={palette.casInk} />
          ))}
          <text x={X(0) + a * 1.6} y={top + size} fontStyle="italic" fontFamily={mathStack()}>
            y
          </text>
          {across && !page.hideEndValues && w.yscl < w.ymax && (
            <text x={X(0) - a * 1.4} y={Y(w.yscl / f.unit.y) + size * 0.35} textAnchor="end">
              {shown(w.yscl)}
            </text>
          )}
          {!page.hideEndValues && (
            <>
              <text x={X(0) - a * 1.4} y={top + size} textAnchor="end">
                {shown(w.ymax)}
              </text>
              <text x={X(0) - a * 1.4} y={bottom - 2} textAnchor="end">
                {shown(w.ymin)}
              </text>
            </>
          )}
        </>
      )}
    </g>
  );
}

/** Badges moved right, one badge-width at a time, until none sits on an earlier one (a triangle's centre and a measurement's label are often close). */
function badgeSpots(want: { x: number; y: number }[], size: number): { x: number; y: number }[] {
  const out: { x: number; y: number }[] = [];
  for (const w of want) {
    const at = { ...w };
    for (let guard = 0; guard < 9 && out.some((o) => Math.abs(o.x - at.x) < size && Math.abs(o.y - at.y) < size); guard++) at.x += size;
    out.push(at);
  }
  return out;
}

/** The points that place a shape, for Select ▸ Region (all inside the box, and it's taken in). */
function shapePoints(s: Shape): Pt[] {
  switch (s.t) {
    case "pt":
      return [s.p];
    case "line":
      return [s.p, s.q];
    case "circle":
      return [
        { x: s.c.x - s.r, y: s.c.y - (s.ry ?? s.r) },
        { x: s.c.x + s.r, y: s.c.y + (s.ry ?? s.r) },
      ];
    case "poly":
      return s.pts;
    case "curve":
      return s.pieces.flat();
    case "value":
      return [s.at];
  }
}

/** Where an object's label goes: under a line's middle, at a circle's top right, by a shape's first corner. */
/**
 * Which side of its point a point's name goes: away from the middle of the
 * figure's points, so a vertex's name sits outside its shape and off its angle
 * marks; up and to the right for a lone point. dx and dy are a unit direction
 * (y up), with the text anchored on the side facing the point. aspect: how tall
 * a unit up is on the screen for one across, here and in labelSpot.
 */
function nameSpot(p: Pt, all: [string, Shape][], aspect: number): { dx: number; dy: number; anchor: "start" | "middle" | "end"; baseline: "auto" | "central" | "hanging" } {
  const pts = all.flatMap(([, s]) => (s.t === "pt" ? [s.p] : []));
  let [dx, dy] = [Math.SQRT1_2, Math.SQRT1_2];
  if (pts.length > 1) {
    const vx = p.x - pts.reduce((a, q) => a + q.x, 0) / pts.length;
    const vy = (p.y - pts.reduce((a, q) => a + q.y, 0) / pts.length) * aspect;
    const len = Math.hypot(vx, vy);
    if (len > 1e-9) [dx, dy] = [vx / len, vy / len];
  }
  return { dx, dy, anchor: dx > 0.35 ? "start" : dx < -0.35 ? "end" : "middle", baseline: dy > 0.35 ? "auto" : dy < -0.35 ? "hanging" : "central" };
}

function labelSpot(s: Shape, aspect: number): Pt {
  switch (s.t) {
    case "pt":
      return s.p;
    case "line": {
      const d = Math.hypot(s.q.x - s.p.x, (s.q.y - s.p.y) * aspect) || 1;
      // Under the line (a measurement goes over it), as the handheld puts s1.
      const n = { x: ((s.q.y - s.p.y) * aspect) / d, y: -(s.q.x - s.p.x) / d };
      const down = n.y > 0 || (Math.abs(n.y) < 1e-9 && n.x > 0) ? -1 : 1;
      return { x: (s.p.x + s.q.x) / 2 + n.x * down * 0.5, y: (s.p.y + s.q.y) / 2 + (n.y * down * 0.9) / aspect };
    }
    case "circle":
      return { x: s.c.x + s.r * 0.75, y: s.c.y + (s.ry ?? s.r) * 0.75 };
    case "poly":
      return { x: s.pts[0]!.x + 0.3, y: s.pts[0]!.y + 0.4 / aspect };
    case "curve":
      return s.pieces[0]?.[0] ?? { x: 0, y: 0 };
    case "value":
      return s.at;
  }
}
