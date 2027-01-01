// Bounded Area (Analyze Graph): the handheld's flow, as pure helpers.
// Axes count as graphs: -1 = x-axis, -2 = y-axis (sentinels; real graphs are f1, f2…).
import type { GraphWindow, Mark, Samples, Tool } from "./model";

export const AXIS_X = -1;
export const AXIS_Y = -2;

export type BoundsTool = Extract<Tool, { kind: "bounds" }>;

// The overlay reads the live plot through this bridge; the shell fills it each render.
export const boundedCtx: {
  current: null | {
    samples: Samples[]; w: GraphWindow; tool: BoundsTool;
    onToolX: (x: number) => void; onConfirm: (x: number) => void;
    onBoundedPick: (n: number, x?: number) => void;
    extra?: Samples[];
  };  pair: { fn: number; other?: number } | null;
  snaps: { lower?: { na: number; nb: number }; upper?: { na: number; nb: number } } | null;
} = { current: null, pair: null, snaps: null };

export const axisSamples = (n: number, w: GraphWindow): Samples =>
  n === AXIS_X ? { n, xs: [w.xmin, w.xmax], ys: [0, 0] } : { n, xs: [0, 0], ys: [w.ymin, w.ymax] };

export const samplesFor = (n: number, samples: Samples[], w: GraphWindow): Samples | undefined =>
  n < 0 ? axisSamples(n, w) : samples.find((s) => s.n === n);

export function yAt(s: Samples, x: number): number {
  const { xs, ys } = s;
  if (xs.length < 2) return NaN;
  if (x <= xs[0]!) return ys[0]!;
  if (x >= xs[xs.length - 1]!) return ys[ys.length - 1]!;
  let lo = 0, hi = xs.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (xs[m]! <= x) lo = m; else hi = m; }
  const t = xs[hi]! === xs[lo]! ? 0 : (x - xs[lo]!) / (xs[hi]! - xs[lo]!);
  return ys[lo]! + t * (ys[hi]! - ys[lo]!);
}

// Crossings by sign change + bisection, and tangent touches (x² on the x-axis) by
// shallow local minima of |f−g|, refined with ternary search — the handheld snaps to both.
export function intersections(a: Samples, b: Samples, w: GraphWindow): { x: number; y: number }[] {
  const vert = (s: Samples) => s.xs.length > 1 && s.xs[0] === s.xs[s.xs.length - 1];
  if (a.n === AXIS_Y || b.n === AXIS_Y) {
    const o = a.n === AXIS_Y ? b : a;
    if (o.n === AXIS_Y) return [];
    const y = o.n === AXIS_X ? 0 : yAt(o, 0);
    return Number.isFinite(y) ? [{ x: 0, y }] : [];
  }
  if (vert(a) && vert(b)) return [];
  // A vertical graph (a relation like x=3) meets a function exactly once.
  if (vert(a) !== vert(b)) {
    const v = vert(a) ? a : b, c = vert(a) ? b : a;
    const x = v.xs[0]!;
    const y = yAt(c, x);
    return Number.isFinite(y) ? [{ x, y }] : [];
  }
  const d = (x: number) => yAt(a, x) - yAt(b, x);
  const out: { x: number; y: number }[] = [];
  const N = 240, span = w.xmax - w.xmin;
  let px = w.xmin, pd = d(px);
  for (let i = 1; i <= N; i++) {
    const x = w.xmin + (i / N) * span, dd = d(x);
    if (Number.isFinite(pd) && Number.isFinite(dd) && pd * dd < 0) {
      let lo = px, hi = x, flo = pd;
      for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2, fm = d(m); if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; } }
      const r = (lo + hi) / 2; out.push({ x: r, y: yAt(a, r) });
    } else if (Number.isFinite(dd) && Math.abs(dd) < 1e-9 * Math.max(1, Math.abs(yAt(a, x)))) {
      out.push({ x, y: yAt(a, x) });
    }
    px = x; pd = dd;
  }
  const M = 480;
  let p0 = Math.abs(d(w.xmin)), p1 = Math.abs(d(w.xmin + span / M));
  for (let i = 2; i <= M; i++) {
    const x = w.xmin + (i / M) * span, p2 = Math.abs(d(x));
    if (p1 <= p0 && p1 <= p2 && p1 < 1e-7 * Math.max(1, Math.abs(yAt(a, x)))) {
      let lo = x - (2 * span) / M, hi = x;
      for (let k = 0; k < 60; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (Math.abs(d(m1)) < Math.abs(d(m2))) hi = m2; else lo = m1; }
      const r = (lo + hi) / 2; out.push({ x: r, y: yAt(a, r) });
    }
    p0 = p1; p1 = p2;
  }
  out.sort((p, q) => p.x - q.x);
  return out.filter((p, i) => i === 0 || p.x - out[i - 1]!.x > span / 1e4);
}

// Nearest point on any curve (axes included), in screen pixels — the hover-bold grab.
export function nearest(list: Samples[], x: number, y: number, w: GraphWindow, rw: number, rh: number, reach: number):
  { n: number; x: number; y: number; d: number } | undefined {
  const PX = (v: number) => ((v - w.xmin) / (w.xmax - w.xmin)) * rw;
  const PY = (v: number) => ((w.ymax - v) / (w.ymax - w.ymin)) * rh;
  let best: { n: number; x: number; y: number; d: number } | undefined;
  for (const s of list) {
    for (let i = 1; i < s.xs.length; i++) {
      const ax = s.xs[i - 1]!, ay = s.ys[i - 1]!, bx = s.xs[i]!, by = s.ys[i]!;
      if (!Number.isFinite(ay) || !Number.isFinite(by)) continue;
      const pax = PX(ax), pay = PY(ay), dx = PX(bx) - pax, dy = PY(by) - pay;
      const t = dx === 0 && dy === 0 ? 0 : Math.max(0, Math.min(1, ((PX(x) - pax) * dx + (PY(y) - pay) * dy) / (dx * dx + dy * dy)));
      const d = Math.hypot(PX(x) - (pax + t * dx), PY(y) - (pay + t * dy));
      if (d <= reach && (!best || d < best.d)) best = { n: s.n, x: ax + t * (bx - ax), y: ay + t * (by - ay), d };
    }
  }
  return best;
}

function simpson(f: (t: number) => number, a: number, b: number, n: number): number {
  if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) return 0;
  const h = (b - a) / n;
  let s = f(a) + f(b);
  for (let i = 1; i < n; i++) s += f(a + i * h) * (i % 2 ? 4 : 2);
  return (s * h) / 3;
}

export const areaX = (a: Samples, b: Samples, lo: number, hi: number): number =>
  simpson((x) => Math.abs(yAt(a, x) - yAt(b, x)), lo, hi, 200);

export function xAtY(s: Samples, y: number, hint: number): number {
  let best = NaN, bd = Infinity;
  const near = (x: number) => {
    const d = Number.isFinite(hint) ? Math.abs(x - hint) : Math.abs(x);
    if (d < bd) { bd = d; best = x; }
  };
  for (let i = 1; i < s.xs.length; i++) {
    const ay = s.ys[i - 1]!, by = s.ys[i]!;
    if (!Number.isFinite(ay) || !Number.isFinite(by) || (ay - y) * (by - y) > 0) continue;
    const t = by === ay ? 0 : (y - ay) / (by - ay);
    near(s.xs[i - 1]! + t * (s.xs[i]! - s.xs[i - 1]!));
  }
  if (!Number.isFinite(best)) {
    // A tangent touch (x²'s vertex on y=0): no crossing, but a sample sits on the line.
    let bi = -1, bdiff = Infinity;
    for (let i = 0; i < s.ys.length; i++) {
      const d = Math.abs(s.ys[i]! - y);
      if (Number.isFinite(d) && d < bdiff) { bdiff = d; bi = i; }
    }
    if (bi >= 0 && bdiff <= 1e-9 * Math.max(1, Math.abs(y))) near(s.xs[bi]!);
  }
  return best;
}

// With the y-axis picked the strips run horizontally: ∫|x(y)|dy, branch nearest the hint.
export function horizontalArea(s: Samples, ya: number, yb: number, hint: number): number {
  let h = hint;
  return simpson((y) => { const x = xAtY(s, y, h); if (Number.isFinite(x)) h = x; return Math.abs(x); }, ya, yb, 200);
}

// The app's own curve colour, registered each render where colourNow is defined.
export const boundedPaint: { colourOf: ((n: number) => string) | null } = { colourOf: null };
// Finished area marks: the click-to-select / del layer reads these.
export const marksCtx: {
  current: null | { marks: Mark[]; w: GraphWindow; samples: Samples[]; busy: boolean };
  deleteMark: ((m: Mark) => void) | null;
} = { current: null, deleteMark: null };

let cacheSamples: Samples[] | null = null;
let cacheExtra: Samples[] | null = null;
let cacheWin = '';
let cacheVal: { x: number; y: number; na: number; nb: number }[] = [];
// Every crossing between every drawn graph (axes included): the handheld's snap targets.
export function allIntersections(samples: Samples[], extra: Samples[], w: GraphWindow): { x: number; y: number; na: number; nb: number }[] {
  const key = String(w.xmin) + ',' + String(w.xmax) + ',' + String(w.ymin) + ',' + String(w.ymax);
  if (cacheSamples === samples && cacheExtra === extra && cacheWin === key) return cacheVal;
  const list: Samples[] = [...samples, ...extra, axisSamples(AXIS_X, w), axisSamples(AXIS_Y, w)];
  const out: { x: number; y: number; na: number; nb: number }[] = [];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      for (const p of intersections(list[i]!, list[j]!, w)) out.push({ x: p.x, y: p.y, na: list[i]!.n, nb: list[j]!.n });
  out.sort((p, q) => p.x - q.x || p.y - q.y);
  cacheVal = out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1]!.x, p.y - out[i - 1]!.y) > (w.xmax - w.xmin) / 1e4);
  cacheSamples = samples;
  cacheExtra = extra;
  cacheWin = key;
  return cacheVal;
}
