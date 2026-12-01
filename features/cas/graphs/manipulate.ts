// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Dragging a graph by hand, as the handheld lets you: a line, a parabola or a
 * sine or cosine wave is grabbed and its function is written afresh as it
 * moves. Where it's grabbed decides what the drag does, as on the handheld:
 *
 * - a line near the middle of the window slides, further out it turns about
 *   its point at the middle (0.5·x+1 → 0.28·x+1, then 0.28·x+1.83);
 * - a parabola at its vertex slides ((x−1.71)²−1.19), on an arm it stretches
 *   about the vertex (2.15·(x−1.71)²−1.19);
 * - a sine wave near a crossing of its middle line slides
 *   (2.08·sin(0.89·x−0.77)+0.48), near a peak or a trough that peak follows
 *   the pointer while the crossing beside it stays put (2.08·sin(0.89·x)).
 *
 * The numbers are rounded to what a pixel is worth (two decimals in the
 * standard window), as the handheld writes them. Pure, so it's tested.
 */
import { parse, type Ast } from "../math/ast";

export type Shape =
  | { kind: "line"; m: number; b: number }
  | { kind: "quad"; a: number; h: number; k: number }
  /** a·f(b·x − c) + d, f being sin or cos. */
  | { kind: "wave"; f: "sin" | "cos"; a: number; b: number; c: number; d: number };

/** What a drag does: slide the graph, or stretch (or, for a line, turn) it. */
export type Grab = { mode: "move" | "stretch"; shape: Shape; x: number; y: number; at?: number; peak?: number };

/** An expression in x as a number, or NaN where it holds anything else (another variable, a command). */
function valueOf(t: Ast, x: number): number {
  switch (t.k) {
    case "num":
      return Number(t.v);
    case "sym":
      return t.name === "x" ? x : t.name === "π" || t.name === "pi" ? Math.PI : t.name === "ℯ" ? Math.E : NaN;
    case "neg":
      return -valueOf(t.a, x);
    case "bin": {
      const [a, b] = [valueOf(t.a, x), valueOf(t.b, x)];
      if (t.op === "+") return a + b;
      if (t.op === "-") return a - b;
      if (t.op === "*") return a * b;
      if (t.op === "/") return a / b;
      if (t.op === "^") return a ** b;
      return NaN;
    }
    case "call": {
      const u = t.args.length === 1 ? valueOf(t.args[0]!, x) : NaN;
      if (t.f === "sin") return Math.sin(u);
      if (t.f === "cos") return Math.cos(u);
      if (t.f === "√" || t.f === "sqrt") return Math.sqrt(u);
      return NaN;
    }
    default:
      return NaN;
  }
}

/** Every call to sin or cos in an expression. */
function trigCalls(t: Ast): Extract<Ast, { k: "call" }>[] {
  if (t.k === "call") return [...(t.f === "sin" || t.f === "cos" ? [t] : []), ...t.args.flatMap(trigCalls)];
  if (t.k === "bin") return [...trigCalls(t.a), ...trigCalls(t.b)];
  if (t.k === "neg") return trigCalls(t.a);
  return [];
}

const PROBES = [-2.3, -0.7, 0.4, 1.9, 3.1];
const near = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * The shape a function's text has, or null for one the handheld doesn't let
 * you drag (a cubic, one with a slider's variable in it …). Trig needs
 * radians: in degrees the wave isn't the one these numbers describe.
 */
export function shapeOf(text: string, radians = true): Shape | null {
  let t: Ast;
  try {
    t = parse(text);
  } catch {
    return null;
  }
  const calls = trigCalls(t);
  if (calls.length > 1) return null;
  if (calls.length === 1) {
    if (!radians) return null;
    const call = calls[0]!;
    const arg = call.args[0];
    if (!arg || call.args.length !== 1) return null;
    // Its argument is b·x − c, and the whole is a·f(…) + d: checked at a few places off the ones used to find them.
    const [u0, u1] = [valueOf(arg, 0), valueOf(arg, 1)];
    const b = u1 - u0;
    const c = -u0;
    if (!Number.isFinite(b) || near(b, 0) || !PROBES.every((x) => near(valueOf(arg, x), b * x - c))) return null;
    const f = call.f as "sin" | "cos";
    const fn = f === "sin" ? Math.sin : Math.cos;
    const [x0, x1] = [(c + 0.3) / b, (c + 1.2) / b];
    const [s0, s1] = [fn(0.3), fn(1.2)];
    const a = (valueOf(t, x1) - valueOf(t, x0)) / (s1 - s0);
    const d = valueOf(t, x0) - a * s0;
    if (!Number.isFinite(a) || near(a, 0) || !PROBES.every((x) => near(valueOf(t, x), a * fn(b * x - c) + d))) return null;
    return { kind: "wave", f, a, b, c, d };
  }
  // A polynomial of degree 1 or 2: through three points, and on it at the others.
  const [y0, y1, y2] = [valueOf(t, 0), valueOf(t, 1), valueOf(t, -1)];
  if (![y0, y1, y2].every(Number.isFinite)) return null;
  const A = (y1 + y2) / 2 - y0;
  const B = (y1 - y2) / 2;
  if (!PROBES.every((x) => near(valueOf(t, x), A * x * x + B * x + y0))) return null;
  if (near(A, 0)) return { kind: "line", m: B, b: y0 };
  return { kind: "quad", a: A, h: -B / (2 * A), k: y0 - (B * B) / (4 * A) };
}

/** A shape's value at x. */
export function shapeAt(s: Shape, x: number): number {
  if (s.kind === "line") return s.m * x + s.b;
  if (s.kind === "quad") return s.a * (x - s.h) ** 2 + s.k;
  return s.a * (s.f === "sin" ? Math.sin : Math.cos)(s.b * x - s.c) + s.d;
}

/** A wave's phase as a sine's: sin(v), whichever it is. */
const phase = (s: Extract<Shape, { kind: "wave" }>, x: number) => s.b * x - s.c + (s.f === "cos" ? Math.PI / 2 : 0);

/**
 * What a press at (x, y) on the graph does, for a window xmin…xmax: slide it
 * (near a line's middle, a parabola's vertex, or a wave's middle line) or
 * stretch it.
 */
export function grab(s: Shape, x: number, y: number, xmin: number, xmax: number): Grab {
  const width = xmax - xmin;
  if (s.kind === "line") {
    const mid = (xmin + xmax) / 2;
    return Math.abs(x - mid) <= width / 6 ? { mode: "move", shape: s, x, y } : { mode: "stretch", shape: s, x, y, at: mid };
  }
  if (s.kind === "quad") return { mode: Math.abs(x - s.h) <= width * 0.04 ? "move" : "stretch", shape: s, x, y };
  const v = phase(s, x);
  if (Math.abs(Math.sin(v)) < 0.5) return { mode: "move", shape: s, x, y };
  // The peak or trough grabbed, and the crossing beside it that stays put: of the two, the one nearer the wave's start.
  const peak = Math.PI / 2 + Math.round((v - Math.PI / 2) / Math.PI) * Math.PI;
  const below = peak - Math.PI / 2;
  const above = peak + Math.PI / 2;
  const fixed = Math.abs(below) <= Math.abs(above) ? below : above;
  return { mode: "stretch", shape: s, x, y, at: fixed, peak };
}

/** The shape once the pointer has gone from where it grabbed the graph to (x, y). */
export function dragShape(g: Grab, x: number, y: number): Shape {
  const s = g.shape;
  const [dx, dy] = [x - g.x, y - g.y];
  if (g.mode === "move") {
    if (s.kind === "line") return { ...s, b: s.b + dy - s.m * dx };
    if (s.kind === "quad") return { ...s, h: s.h + dx, k: s.k + dy };
    return { ...s, c: s.c + s.b * dx, d: s.d + dy };
  }
  if (s.kind === "line") {
    // Turned about its point at the middle of the window, through the pointer.
    const mid = g.at!;
    const cy = s.m * mid + s.b;
    if (Math.abs(x - mid) < 1e-9) return s;
    const m = (y - cy) / (x - mid);
    return { kind: "line", m, b: cy - m * mid };
  }
  if (s.kind === "quad") {
    // Stretched about the vertex, through the pointer (never flat, never past the vertex's line).
    const run = (x - s.h) ** 2;
    if (run < 1e-12) return s;
    const a = (y - s.k) / run;
    return Math.abs(a) < 1e-9 ? s : { ...s, a };
  }
  // The peak follows the pointer; the crossing at phase `at` stays where it was.
  const shift = s.f === "cos" ? Math.PI / 2 : 0;
  const xFixed = (g.at! - shift + s.c) / s.b;
  const run = x - xFixed;
  const turn = g.peak! - g.at!;
  // Not across the fixed crossing: the wave would turn over.
  if (Math.abs(run) < 1e-9 || Math.sign(run) !== Math.sign(turn / s.b)) return s;
  const b = turn / run;
  const a = (y - s.d) / Math.sin(g.peak!);
  if (Math.abs(a) < 1e-9) return s;
  return { ...s, a, b, c: b * xFixed - (g.at! - shift) };
}

/** Decimals a value is written to when a pixel is worth `unit`: two in the standard window, as the handheld writes them. */
export function decimalsFor(unit: number): number {
  return Math.min(8, Math.max(0, Math.ceil(-Math.log10(unit))));
}

/** A number to n decimals, without trailing zeros, in the typed form (-0.77, never "−0.77" or "-0"). */
function num(v: number, n: number): string {
  const r = Number(v.toFixed(n));
  return String(Object.is(r, -0) ? 0 : r);
}

/** "+ 1.83", "- 1.19" or nothing for 0, to follow a term. */
const plus = (v: string) => (v === "0" ? "" : v.startsWith("-") ? `-${v.slice(1)}` : `+${v}`);
/** A coefficient before a factor: nothing for 1, "-" for −1. */
const times = (v: string) => (v === "1" ? "" : v === "-1" ? "-" : `${v}*`);

/**
 * A shape as the function's new text, as the handheld writes it:
 * 0.28*x+1.83, 2.15*(x-1.71)^2-1.19, 2.08*sin(0.89*x-0.77)+0.48.
 * xd and yd are the decimals for values along each axis.
 */
export function shapeText(s: Shape, xd: number, yd: number): string {
  if (s.kind === "line") {
    const m = num(s.m, Math.max(xd, yd));
    const b = num(s.b, yd);
    if (m === "0") return b;
    return `${times(m)}x${plus(b)}`;
  }
  if (s.kind === "quad") {
    const h = num(s.h, xd);
    const base = h === "0" ? "x^2" : `(x${plus(num(-s.h, xd))})^2`;
    return `${times(num(s.a, Math.max(xd, yd)))}${base}${plus(num(s.k, yd))}`;
  }
  const b = num(s.b, xd);
  const arg = `${times(b)}x${plus(num(-s.c, xd))}`;
  return `${times(num(s.a, yd))}${s.f}(${arg})${plus(num(s.d, yd))}`;
}
