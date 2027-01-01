import { readFileSync, writeFileSync } from "node:fs";
const files = {}; const errors = [];
const read = (f) => (files[f] ??= readFileSync(f, "utf8"));

const esc = (s) => {
  let out = "";
  for (const c of s) {
    if (".*+?^${}()|[]\\".includes(c)) out += "\\";
    out += c;
  }
  return out;
};
const flex = (s) => esc(s).replace(new RegExp("\\s+", "g"), "\\s+");

function sub(f, from, to) {
  const src = read(f);
  const re = new RegExp(flex(from), "g");
  const all = src.match(re);
  if (!all) { errors.push(f + ": NOT FOUND: " + from.slice(0, 110) + "..."); return; }
  if (all.length > 1) { errors.push(f + ": AMBIGUOUS (" + all.length + "): " + from.slice(0, 110) + "..."); return; }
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

const BD = "features/cas/graphs/bounded.ts";
const BO = "features/cas/graphs/bounded-overlay.tsx";
const GA = "features/cas/graphs/graphs-app.tsx";

// yAt: a zero-width column (vertical graph) must not divide by zero.
sub(BD, "const t = (x - xs[lo]!) / (xs[hi]! - xs[lo]!);",
  "const t = xs[hi]! === xs[lo]! ? 0 : (x - xs[lo]!) / (xs[hi]! - xs[lo]!);");

// intersections: vertical graphs (x=3) meet a function exactly once, exactly.
let bdSrc = read(BD);
const m = /export function intersections\(/.exec(bdSrc);
const blk = m && matchBlock(bdSrc, m.index);
if (!m || !blk) errors.push(BD + ": intersections body not found");
else {
  const newFn = 
    "export function intersections(a: Samples, b: Samples, w: GraphWindow): { x: number; y: number }[] {\n" +
    "  const vert = (s: Samples) => s.xs.length > 1 && s.xs[0] === s.xs[s.xs.length - 1];\n" +
    "  if (a.n === AXIS_Y || b.n === AXIS_Y) {\n" +
    "    const o = a.n === AXIS_Y ? b : a;\n" +
    "    if (o.n === AXIS_Y) return [];\n" +
    "    const y = o.n === AXIS_X ? 0 : yAt(o, 0);\n" +
    "    return Number.isFinite(y) ? [{ x: 0, y }] : [];\n" +
    "  }\n" +
    "  if (vert(a) && vert(b)) return [];\n" +
    "  if (vert(a) !== vert(b)) {\n" +
    "    const v = vert(a) ? a : b, c = vert(a) ? b : a;\n" +
    "    const x = v.xs[0]!;\n" +
    "    const y = yAt(c, x);\n" +
    "    return Number.isFinite(y) ? [{ x, y }] : [];\n" +
    "  }\n" +
    "  const d = (x: number) => yAt(a, x) - yAt(b, x);\n" +
    "  const out: { x: number; y: number }[] = [];\n" +
    "  const N = 240, span = w.xmax - w.xmin;\n" +
    "  let px = w.xmin, pd = d(px);\n" +
    "  for (let i = 1; i <= N; i++) {\n" +
    "    const x = w.xmin + (i / N) * span, dd = d(x);\n" +
    "    if (Number.isFinite(pd) && Number.isFinite(dd) && pd * dd < 0) {\n" +
    "      let lo = px, hi = x, flo = pd;\n" +
    "      for (let k = 0; k < 48; k++) { const m = (lo + hi) / 2, fm = d(m); if (flo * fm <= 0) hi = m; else { lo = m; flo = fm; } }\n" +
    "      const r = (lo + hi) / 2; out.push({ x: r, y: yAt(a, r) });\n" +
    "    } else if (Number.isFinite(dd) && Math.abs(dd) < 1e-9 * Math.max(1, Math.abs(yAt(a, x)))) {\n" +
    "      out.push({ x, y: yAt(a, x) });\n" +
    "    }\n" +
    "    px = x; pd = dd;\n" +
    "  }\n" +
    "  const M = 480;\n" +
    "  let p0 = Math.abs(d(w.xmin)), p1 = Math.abs(d(w.xmin + span / M));\n" +
    "  for (let i = 2; i <= M; i++) {\n" +
    "    const x = w.xmin + (i / M) * span, p2 = Math.abs(d(x));\n" +
    "    if (p1 <= p0 && p1 <= p2 && p1 < 1e-7 * Math.max(1, Math.abs(yAt(a, x)))) {\n" +
    "      let lo = x - (2 * span) / M, hi = x;\n" +
    "      for (let k = 0; k < 60; k++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (Math.abs(d(m1)) < Math.abs(d(m2))) hi = m2; else lo = m1; }\n" +
    "      const r = (lo + hi) / 2; out.push({ x: r, y: yAt(a, r) });\n" +
    "    }\n" +
    "    p0 = p1; p1 = p2;\n" +
    "  }\n" +
    "  out.sort((p, q) => p.x - q.x);\n" +
    "  return out.filter((p, i) => i === 0 || p.x - out[i - 1]!.x > span / 1e4);\n" +
    "}";
  files[BD] = bdSrc.slice(0, m.index) + newFn + bdSrc.slice(blk.close + 1);
}

// The bridge carries the extra drawn graphs (straight-line relations).
sub(BD, "onBoundedPick: (n: number, x?: number) => void;",
  "onBoundedPick: (n: number, x?: number) => void;\n    extra?: Samples[];");

// All-pairs snapping, memoised so dragging the bound stays smooth.
let bdSrc2 = read(BD);
if (!bdSrc2.includes("export function allIntersections(")) {
  files[BD] = bdSrc2 + "\n" +
    "let cacheSamples = null, cacheExtra = null, cacheWin = '';\n" +
    "let cacheVal = [];\n" +
    "export function allIntersections(samples, extra, w) {\n" +
    "  const key = String(w.xmin) + ',' + String(w.xmax) + ',' + String(w.ymin) + ',' + String(w.ymax);\n" +
    "  if (cacheSamples === samples && cacheExtra === extra && cacheWin === key) return cacheVal;\n" +
    "  const list = [...samples, ...extra, axisSamples(AXIS_X, w), axisSamples(AXIS_Y, w)];\n" +
    "  const out = [];\n" +
    "  for (let i = 0; i < list.length; i++)\n" +
    "    for (let j = i + 1; j < list.length; j++)\n" +
    "      for (const p of intersections(list[i], list[j], w)) out.push(p);\n" +
    "  out.sort((p, q) => p.x - q.x || p.y - q.y);\n" +
    "  cacheVal = out.filter((p, i) => i === 0 || Math.hypot(p.x - out[i - 1].x, p.y - out[i - 1].y) > (w.xmax - w.xmin) / 1e4);\n" +
    "  cacheSamples = samples; cacheExtra = extra; cacheWin = key;\n" +
    "  return cacheVal;\n" +
    "}\n";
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
sub(BO, "`f${hover.n}(x)`",
  "hover.n >= 1000 ? `r${hover.n - 1000}` : `f${hover.n}(x)`");

// graphs-app: feed the straight-line relations into the bridge.
sub(GA, 'if (tool?.kind === "bounds" && tool.type === "bounded") boundedCtx.current = { samples, w, tool, onToolX, onConfirm, onBoundedPick };',
  'if (tool?.kind === "bounds" && tool.type === "bounded") boundedCtx.current = { samples, extra: boundedExtra(page, w), w, tool, onToolX, onConfirm, onBoundedPick };');
sub(GA, 'boundedPaint.colourOf = (n: number) => (n < 0 ? "var(--color-casInk, #16233a)" : colourNow(n));',
  'boundedPaint.colourOf = (n: number) => (n < 0 ? "var(--color-casInk, #16233a)" : colourNow(n));\n' +
  'const boundedExtra = (page: GraphsPage, w: { xmin: number; xmax: number; ymin: number; ymax: number }): Samples[] => {\n' +
  '  const out: Samples[] = [];\n' +
  '  for (const r of page.relations ?? []) {\n' +
  '    if ((r as { hidden?: boolean }).hidden) continue;\n' +
  '    const t = String((r as { text?: string }).text ?? "").replace(new RegExp("\\\\s+", "g"), "");\n' +
  '    const vx = new RegExp("^x=([-+0-9.eE]+)$").exec(t);\n' +
  '    const hy = new RegExp("^y=([-+0-9.eE]+)$").exec(t);\n' +
  '    if (vx) out.push({ n: 1000 + r.n, xs: [parseFloat(vx[1]), parseFloat(vx[1])], ys: [w.ymin, w.ymax] });\n' +
  '    else if (hy) out.push({ n: 1000 + r.n, xs: [w.xmin, w.xmax], ys: [parseFloat(hy[1]), parseFloat(hy[1])] });\n' +
  '  }\n' +
  '  return out;\n' +
  '};');

if (errors.length) {
  console.error("PATCH 8 FAILED — nothing was changed. Send this output back:\n");
  for (const e of errors) console.error("• " + e + "\n");
  process.exit(1);
}
for (const [f, src] of Object.entries(files)) writeFileSync(f, src);
console.log("PATCH 8 OK — " + Object.keys(files).join(", "));
