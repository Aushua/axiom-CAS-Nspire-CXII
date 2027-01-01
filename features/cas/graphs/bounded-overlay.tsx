// Bounded Area overlay: two-graph pick (axes count), snap badges, bold hover, live shade.
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { AXIS_X, AXIS_Y, allIntersections, areaX, axisSamples, boundedCtx, boundedPaint, horizontalArea, nearest, samplesFor, yAt, type BoundsTool } from "./bounded";
import type { Samples } from "./model";

const INK = "var(--color-casInk, #16233a)";
const SHADE = "var(--color-casBlue, #4a7edb)";
const fmt = (v: number) => (Math.abs(v) >= 1e6 ? v.toExponential(3) : String(parseFloat(v.toFixed(4))));

function Tag({ x, y, text }: { x: number; y: number; text: string }) {
  return (
    <div className="pointer-events-none absolute flex items-center gap-[0.6cqw] font-casui"
      style={{ left: `${Math.min(70, Math.max(1, x + 2))}%`, top: `${Math.min(88, Math.max(1, y - 7))}%`, fontSize: "1.7cqw", color: INK }}>
      <span>{text}</span>
      
    </div>
  );
}

export function BoundedArea({ tool }: { tool: BoundsTool }) {
  const ctx = boundedCtx.current;
  const [hover, setHover] = useState<{ n: number; x: number; y: number } | null>(null);
  const [badge, setBadge] = useState<{ text: string; x: number; y: number; na?: number; nb?: number } | null>(null);
  const cands = useRef<{ x: number; y: number; na: number; nb: number }[]>([]);
  const ci = useRef(0);
  const asking = tool.stage === "graph" || tool.stage === "graph2";
  const isY = tool.fn === AXIS_Y || tool.other === AXIS_Y;

  useEffect(() => {
    if (tool.stage === "graph") { boundedCtx.pair = null; setHover(null); setBadge(null); }
  }, [tool.stage]);

  // Tab cycles the snap candidates, as the handheld's (tab) badge promises.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const c = boundedCtx.current;
      if (e.key !== "Tab" || !c || (tool.stage !== "lower" && tool.stage !== "upper")) return;
      const list = cands.current;
      if (!list.length) return;
      e.preventDefault(); e.stopPropagation();
      ci.current = (ci.current + 1) % list.length;
      const p = list[ci.current]!;
      c.onToolX(isY ? p.y : p.x);
      setBadge({ text: "intersection point", x: p.x, y: p.y, na: p.na, nb: p.nb });
    };
    window.addEventListener("keydown", h, true);
    return () => window.removeEventListener("keydown", h, true);
  }, [tool.stage, isY]);

  if (!ctx) return null;
  const { w, samples } = ctx;
  const curves: Samples[] = [...samples, ...(ctx.extra ?? [])];
  const all: Samples[] = [...curves, axisSamples(AXIS_X, w), axisSamples(AXIS_Y, w)];
  const pairIds = [tool.fn, tool.other].filter((n): n is number => n !== undefined);
  const pair = pairIds.map((n) => samplesFor(n, samples, w)).filter((s): s is Samples => !!s);
  const PX = (v: number) => ((v - w.xmin) / (w.xmax - w.xmin)) * 100;
  const PY = (v: number) => ((w.ymax - v) / (w.ymax - w.ymin)) * 100;
  const world = (e: RPointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { r, x: w.xmin + ((e.clientX - r.left) / r.width) * (w.xmax - w.xmin), y: w.ymax - ((e.clientY - r.top) / r.height) * (w.ymax - w.ymin) };
  };

  const onMove = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const { r, x, y } = world(e);
    const reach = Math.max(14, r.height * 0.05);
    if (asking) {
      const hit = nearest(all, x, y, w, r.width, r.height, reach);
      setHover(hit ? { n: hit.n, x: hit.x, y: hit.y } : null);
      setBadge(null);
      return;
    }
    if (tool.stage === "done") return;
    const hits = allIntersections(samples, ctx.extra ?? [], w);
    cands.current = hits;
    let snap: { x: number; y: number; text: string; na?: number; nb?: number } | null = null;
    let bd = 10;
    for (const p of hits) {
      const d = Math.hypot(((p.x - x) / (w.xmax - w.xmin)) * r.width, ((p.y - y) / (w.ymax - w.ymin)) * r.height);
      if (d < bd) { bd = d; snap = { x: p.x, y: p.y, text: "intersection point", na: p.na, nb: p.nb }; }
    }
    if (!snap) {
      const hit = nearest(pair, x, y, w, r.width, r.height, reach);
      if (hit) snap = { x: hit.x, y: hit.y, text: "point on" };
      setHover(hit ? { n: hit.n, x: hit.x, y: hit.y } : null);
    } else setHover(null);
    ctx.onToolX(isY ? (snap ? snap.y : y) : (snap ? snap.x : x));
    setBadge(snap ? { text: snap.text, x: snap.x, y: snap.y, na: snap.na, nb: snap.nb } : null);
  };

  const onDown = (e: RPointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (asking) { if (hover) ctx.onBoundedPick(hover.n); return; }
    if (tool.stage === "done") return;
    const { x, y } = world(e);
    const param = badge ? (isY ? badge.y : badge.x) : isY ? y : x;
    ctx.onToolX(param);
    if (badge && badge.na !== undefined && badge.nb !== undefined && (tool.stage === "lower" || tool.stage === "upper")) {
  const reg = boundedCtx.snaps ?? { lower: undefined, upper: undefined };
  if (tool.stage === "lower") boundedCtx.snaps = { ...reg, lower: { na: badge.na, nb: badge.nb } };
  else boundedCtx.snaps = { ...reg, upper: { na: badge.na, nb: badge.nb } };
}
if (tool.stage === "upper" && isY) ctx.onBoundedPick(-99, param);
else ctx.onConfirm(param);
  };

  const pts = (s: Samples) => s.xs.map((x, i) => (Number.isFinite(s.ys[i]!) ? `${PX(x)},${PY(s.ys[i]!)}` : "")).filter(Boolean).join(" ");
  const boldN = hover?.n ?? (asking ? (tool.stage === "graph" ? tool.fn : tool.other) : undefined);
  const bold = boldN !== undefined ? samplesFor(boldN, curves, w) : undefined;
  let shade = "", value = NaN, a = 0, b = 0;
  if ((tool.stage === "upper" || tool.stage === "done") && tool.lower !== undefined && pair.length === 2) {
    a = Math.min(tool.lower, tool.x); b = Math.max(tool.lower, tool.x);
    const poly: string[] = [];
    if (!isY) {
      const A = pair[0]!, B = pair[1]!;
      for (let i = 0; i <= 60; i++) { const x = a + (i / 60) * (b - a); poly.push(`${PX(x)},${PY(yAt(A, x))}`); }
      for (let i = 60; i >= 0; i--) { const x = a + (i / 60) * (b - a); poly.push(`${PX(x)},${PY(yAt(B, x))}`); }
      value = areaX(A, B, a, b);
    } else {
      const C = pair.find((s) => s.n >= 0)!;
      poly.push(`${PX(0)},${PY(a)}`);
      let h = 1;
      for (let i = 0; i <= 60; i++) {
        const y = a + (i / 60) * (b - a);
        let x = NaN;
        for (let k = 1; k < C.xs.length; k++) {
          const ay = C.ys[k - 1]!, by = C.ys[k]!;
          if (!Number.isFinite(ay) || !Number.isFinite(by) || (ay - y) * (by - y) > 0) continue;
          const t = by === ay ? 0 : (y - ay) / (by - ay);
          const cx = C.xs[k - 1]! + t * (C.xs[k]! - C.xs[k - 1]!);
          if (!Number.isFinite(x) || Math.abs(cx - h) < Math.abs(x - h)) x = cx;
        }
        if (Number.isFinite(x)) h = x;
        poly.push(`${PX(Number.isFinite(x) ? x : 0)},${PY(y)}`);
      }
      poly.push(`${PX(0)},${PY(b)}`);
      value = horizontalArea(C, a, b, 1);
    }
    shade = poly.join(" ");
  }

  return (
    <div className="absolute inset-0" style={{ touchAction: "none" }}
      onPointerMove={onMove} onPointerDown={onDown} onPointerLeave={() => { setHover(null); setBadge(null); }}>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {shade && <polygon points={shade} fill={SHADE} opacity={0.3} />}
        {bold && <polyline points={pts(bold)} fill="none" stroke={boundedPaint.colourOf?.(bold.n) ?? bold.colour ?? INK} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      {asking && hover && (
        <Tag x={PX(hover.x)} y={PY(hover.y)} text={hover.n === AXIS_X ? "axis x" : hover.n === AXIS_Y ? "axis y" : hover.n >= 1000 ? `r${hover.n - 1000}` : `f${hover.n}(x)`} />
      )}
      {badge && <Tag x={PX(badge.x)} y={PY(badge.y)} text={badge.text} />}
      {shade && Number.isFinite(value) && (
        <div className="pointer-events-none absolute font-casui"
          style={{ left: `${Math.min(80, Math.max(4, PX((a + b) / 2)))}%`, top: `${Math.min(86, PY(0) + 3)}%`, fontSize: "1.7cqw", color: INK }}>
          {fmt(value)}
        </div>
      )}
    </div>
  );
}
