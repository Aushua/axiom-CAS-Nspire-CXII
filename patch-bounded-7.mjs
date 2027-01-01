import { readFileSync, writeFileSync } from "node:fs";
const files = {}; const errors = [];
const read = (f) => (files[f] ??= readFileSync(f, "utf8"));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const flex = (s) => esc(s).replace(/\s+/g, "\\s+");
function sub(f, from, to) {
  const src = read(f);
  const re = new RegExp(flex(from), "g");
  const all = src.match(re);
  if (!all) { errors.push(`${f}: NOT FOUND: ${from.slice(0, 110)}...`); return; }
  if (all.length > 1) { errors.push(`${f}: AMBIGUOUS (${all.length}): ${from.slice(0, 110)}...`); return; }
  files[f] = src.replace(re, to);
}
function matchBlock(src, startIdx) {
  const open = src.indexOf("{", startIdx);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (!depth) return { open, close: i }; }
  }
  return null;
}
const BD = "features/cas/graphs/bounded.ts", BO = "features/cas/graphs/bounded-overlay.tsx",
  GA = "features/cas/graphs/graphs-app.tsx";

// yAt: a zero-width column (vertical graph) must not divide by zero.
sub(BD, "const t = (x - xs[lo]!) / (xs[hi]! - xs[lo]!);",
  "const t = xs[hi]! === xs[lo]! ? 0 : (x - xs[lo]!) / (xs[hi]! - xs[lo]!);");

// intersections: vertical graphs (x=3) meet a function exactly once, exactly.
{
  const src = read(BD);
  const m = /export function intersections\(/.exec(src);
  const blk = m && matchBlock(src, m.index);
  if (!m || !blk) errors.push(BD + ": intersections body not found");
  else files[BD] = src.slice(0, m.index) + `export function intersections(a: Samples, b: Samples, w: GraphWindow): { x: number; y: number }[] {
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
      for (let k = 0; k < 60; k

[eric@cachyos-x8664 axiom-fork]$ 

[eric@cachyos-x8664 axiom-fork]$ 

[eric@cachyos-x8664 axiom-fork]$ 

[eric@cachyos-x8664 axiom-fork]$ 

[eric@cachyos-x8664 axiom-fork]$ cat > patch-bounded-7.mjs <<'EOF_PATCH7'
import { readFileSync, writeFileSync } from "node:fs";
const files = {}; const errors = [];
const read = (f) => (files[f] ??= readFileSync(f, "utf8"));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const flex = (s) => esc(s).replace(/\s+/g, "\\s+");
function sub(f, from, to) {
  const src = read(f);
  const re = new RegExp(flex(from), "g");
  const all = src.match(re);
  if (!all) { errors.push(`${f}: NOT FOUND: ${from.slice(0, 110)}...`); return; }
  if (all.length > 1) { errors.push(`${f}: AMBIGUOUS (${all.length}): ${from.slice(0, 110)}...`); return; }
  files[f] = src.replace(re, to);
}
function matchBlock(src, startIdx) {
  const open = src.indexOf("{", startIdx);
  if (open < 0) return null;
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") { depth--; if (!depth) return { open, close: i }; }
  }
  return null;
}
const BD = "features/cas/graphs/bounded.ts", BO = "features/cas/graphs/bounded-overlay.tsx",
  GA = "features/cas/graphs/graphs-app.tsx";

// yAt: a zero-width column (vertical graph) must not divide by zero.
sub(BD, "const t = (x - xs[lo]!) / (xs[hi]! - xs[lo]!);",
  "const t = xs[hi]! === xs[lo]! ? 0 : (x - xs[lo]!) / (xs[hi]! - xs[lo]!);");

// intersections: vertical graphs (x=3) meet a function exactly once, exactly.
{
  const src = read(BD);
  const m = /export function intersections\(/.exec(src);
  const blk = m && matchBlock(src, m.index);
  if (!m || !blk) errors.push(BD + ": intersections body not found");
  else files[BD] = src.slice(0, m.index) + `export function intersections(a: Samples, b: Samples, w: GraphWindow): { x: number; y: number }[] {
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
}` + src.slice(blk.close + 1);
}

// The bridge carries the extra drawn graphs (straight-line relations).
sub(BD, "onBoundedPick: (n: number, x?: number) => void;",
  "onBoundedPick: (n: number, x?: number) => void;\n    extra?: Samples[];");

// All-pairs snapping, memoised so dragging the bound stays smooth.
{
  const src = read(BD);
  if (!src.includes("export function allIntersections(")) files[BD] = src + `
let cacheSamples: Samples[] | null = null, cacheExtra: Samples[] | null = null, cacheWin = "";
let cacheVal: { x: number; y: number }[] = [];
/** Every crossing between every drawn graph (axes included) — the handheld's snap targets. */
export function allIntersections(samples: Samples[], extra: Samples[], w: GraphWindow): { x: number; y: number }[] {
  const key = \`\${w.xmin},\${w.xmax},\${w.ymin},\${w.ymax}\`;
  if (cacheSamples === samples && cacheExtra === extra && cacheWin === key) return cacheVal;
  const list = [...samples, ...extra, axisSamples(AXIS_X, w), axisSamples(AXIS_Y, w)];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++)
      for (const p of intersections(list[i]!, list[j]!, w)) out.push(p);
  out.sort((p, q) => p.x - q.x || p.y - q.y);
  cacheVal = out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1]!.x, p.y - out[i - 1]!.y) > (w.xmax - w.xmin) / 1e4);
  cacheSamples = samples; cacheExtra = extra; cacheWin = key;
  return cacheVal;
}
`;
}

// overlay: snap against every graph; hover/bold and tags know relation graphs.
sub(BO, 'import { AXIS_X, AXIS_Y, areaX, axisSamples, boundedCtx, boundedPaint, horizontalArea, intersections, nearest, samplesFor, yAt, type BoundsTool } from "./bounded";',
  'import { AXIS_X, AXIS_Y, allIntersections, areaX, axisSamples, boundedCtx, boundedPaint, horizontalArea, nearest, samplesFor, yAt, type BoundsTool } from "./bounded";');
sub(BO, "const all: Samples[] = [...samples, axisSamples(AXIS_X, w), axisSamples(AXIS_Y, w)];",
  "const curves: Samples[] = [...samples, ...(ctx.extra ?? [])];\n  const all: Samples[] = [...curves, axisSamples(AXIS_X, w), axisSamples(AXIS_Y, w)];");
sub(BO, "const hits = pair.length === 2 ? intersections(pair[0]!, pair[1]!, w) : [];",
  "const hits = allIntersections(samples, ctx.extra ?? [], w);");
sub(BO, "const bold = boldN !== undefined ? samplesFor(boldN, samples, w) : undefined;",
  "const bold = boldN !== undefined ? samplesFor(boldN, curves, w) : undefined;");
// Short unique fragment: the hover tag's label for a function graph.
sub(BO, '`f${hover.n}(x)`',
  'hover.n >= 1000 ? `r${hover.n - 1000}` : `f${hover.n}(x)`');

// graphs-app: feed the straight-line relations into the bridge.
sub(GA, 'if (tool?.kind === "bounds" && tool.type === "bounded") boundedCtx.current = { samples, w, tool, onToolX, onConfirm, onBoundedPick };',
  'if (tool?.kind === "bounds" && tool.type === "bounded") boundedCtx.current = { samples, extra: boundedExtra(page, w), w, tool, onToolX, onConfirm, onBoundedPick };');
sub(GA, 'boundedPaint.colourOf = (n: number) => (n < 0 ? "var(--color-casInk, #16233a)" : colourNow(n));',
  ['boundedPaint.colourOf = (n: number) => (n < 0 ? "var(--color-casInk, #16233a)" : colourNow(n));',
   "// Bounded Area: every drawn graph is a snap target — straight relations like x=3 count (handheld).",
   "const boundedExtra = (page: GraphsPage, w: { xmin: number; xmax: number; ymin: number; ymax: number }): Samples[] => {",
   "  const out: Samples[] = [];",
   "  for (const r of page.relations ?? []) {",
   "    if ((r as { hidden?: boolean }).hidden) continue;",
   '    const t = String((r as { text?: string }).text ?? "").replace(/\\s+/g, "");',
   "    const vx = /^x=([-+0-9.eE]+)$/.exec(t);",
   "    const hy = /^y=([-+0-9.eE]+)$/.exec(t);",
   "    if (vx) out.push({ n: 1000 + r.n, xs: [parseFloat(vx[1]!), parseFloat(vx[1]!)], ys: [w.ymin, w.ymax] });",
   "    else if (hy) out.push({ n: 1000 + r.n, xs: [w.xmin, w.xmax], ys: [parseFloat(hy[1]!), parseFloat(hy[1]!)] });",
   "  }",
   "  return out;",
   "};"].join("\n"));

if (errors.length) {
  console.error("PATCH 7 FAILED — nothing was changed. Send this output back:\n");
  for (const e of errors) console.error("• " + e + "\n");
  process.exit(1);
}
for (const [f, src] of Object.entries(files)) writeFileSync(f, src);
console.log("PATCH 7 OK — " + Object.keys(files).join(", "));
