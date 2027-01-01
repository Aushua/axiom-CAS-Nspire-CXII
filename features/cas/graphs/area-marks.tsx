// Select an Analyze Graph area by click; del/backspace removes it (handheld).
import { useEffect, useState } from "react";
import { AXIS_X, axisSamples, marksCtx, samplesFor, yAt } from "./bounded";
import type { Mark } from "./model";

const INK = "var(--color-casInk, #16233a)";
type AreaMark = Mark & { kind: "area" };

export function AreaMarkLayer() {
  const [sel, setSel] = useState(-1);
  useEffect(() => {
    const down = (e: PointerEvent) => {
      const t = e.target as Element | null;
      if (!t || !t.closest("[data-area-mark]")) setSel(-1);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Delete" && e.key !== "Backspace") return;
      const c = marksCtx.current;
      if (!c || c.busy || sel < 0) return;
      const areas = c.marks.filter((m): m is AreaMark => m.kind === "area" && !m.gone);
      const m = areas[sel];
      if (!m || !marksCtx.deleteMark) return;
      e.preventDefault();
      e.stopPropagation();
      marksCtx.deleteMark(m);
      setSel(-1);
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("keydown", key, true);
    };
  }, [sel]);
  const ctx = marksCtx.current;
  if (!ctx || ctx.busy) return null;
  const { w, samples } = ctx;
  const areas = ctx.marks.filter((m): m is AreaMark => m.kind === "area" && !m.gone);
  const PX = (v: number) => ((v - w.xmin) / (w.xmax - w.xmin)) * 100;
  const PY = (v: number) => ((w.ymax - v) / (w.ymax - w.ymin)) * 100;
  return (
    <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" style={{ pointerEvents: "none" }}>
      {areas.map((m, i) => {
        const A = samplesFor(m.fn, samples, w);
        const B = m.other === undefined ? axisSamples(AXIS_X, w) : samplesFor(m.other, samples, w);
        if (!A || !B) return null;
        const lo = Math.min(m.a, m.b), hi = Math.max(m.a, m.b);
        const pts: string[] = [];
        for (let k = 0; k <= 48; k++) {
          const x = lo + (k / 48) * (hi - lo), y = yAt(A, x);
          if (Number.isFinite(y)) pts.push(`${PX(x)},${PY(y)}`);
        }
        for (let k = 48; k >= 0; k--) {
          const x = lo + (k / 48) * (hi - lo), y = yAt(B, x);
          if (Number.isFinite(y)) pts.push(`${PX(x)},${PY(y)}`);
        }
        if (pts.length < 3) return null;
        return (
          <polygon key={`${m.fn}:${m.other ?? "ax"}:${m.a}:${m.b}`} data-area-mark="" points={pts.join(" ")}
            fill="transparent" stroke={i === sel ? INK : "none"} strokeWidth={1.6} strokeDasharray="5 4"
            vectorEffect="non-scaling-stroke" style={{ pointerEvents: "visibleFill", cursor: "pointer" }}
            onPointerDown={(e) => { e.stopPropagation(); setSel(i === sel ? -1 : i); }} />
        );
      })}
    </svg>
  );
}
