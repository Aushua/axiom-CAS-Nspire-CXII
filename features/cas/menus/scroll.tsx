// SPDX-License-Identifier: GPL-3.0-or-later
// The handheld's scrolling marks: a dialog's scrollbar, and a menu's blue ▲ ▼ for rows out of sight.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/shared/lib/utils";

type Metrics = { top: number; height: number; view: number };

/** How far el is scrolled, how tall its content is and how much of it shows; kept up to date. */
function useScrollMetrics(el: HTMLElement | null): Metrics {
  const [m, setM] = useState<Metrics>({ top: 0, height: 0, view: 0 });
  const read = useRef(() => {});
  read.current = () => {
    if (!el) return;
    const next = { top: el.scrollTop, height: el.scrollHeight, view: el.clientHeight };
    setM((p) => (p.top === next.top && p.height === next.height && p.view === next.view ? p : next));
  };
  // Content changes arrive with the owner's re-render, so measure after each one.
  useLayoutEffect(() => read.current());
  useEffect(() => {
    if (!el) return;
    const on = () => read.current();
    el.addEventListener("scroll", on, { passive: true });
    const ro = new ResizeObserver(on);
    ro.observe(el);
    return () => {
      el.removeEventListener("scroll", on);
      ro.disconnect();
    };
  }, [el]);
  return m;
}

const Tri = ({ up, className }: { up: boolean; className?: string }) => (
  <svg aria-hidden viewBox="0 0 10 6" className={className}>
    <path d={up ? "M5 0 L10 6 L0 6 Z" : "M0 0 L10 0 L5 6 Z"} fill="currentColor" />
  </svg>
);

/**
 * A dialog's scrollbar, drawn as the handheld draws it (Document Settings):
 * a grey track with ▲ and ▼ at its ends and a darker thumb. Shown only when
 * `target` overflows; the arrows step, the track pages and the thumb drags.
 */
export function ScrollBar({ target }: { target: HTMLElement | null }) {
  const { top, height, view } = useScrollMetrics(target);
  const track = useRef<HTMLDivElement>(null);
  if (!target || height <= view + 1) return null;
  const step = (by: number) => target.scrollBy({ top: by });
  return (
    <div aria-hidden className="ml-[1.4cqw] flex w-[3.2cqw] shrink-0 flex-col items-stretch bg-casRowAlt">
      <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => step(-view / 4)} className="flex h-[3.2cqw] items-center justify-center text-casInk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 hover:opacity-90 active:opacity-80 disabled:opacity-50 disabled:pointer-events-none">
        <Tri up className="w-[2cqw]" />
      </button>
      <div
        ref={track}
        className="relative min-h-0 flex-1"
        onMouseDown={(e) => {
          e.preventDefault();
          // A click on the track above or below the thumb pages that way.
          if (e.target === e.currentTarget) step((e.nativeEvent.offsetY / e.currentTarget.clientHeight < top / height ? -1 : 1) * view);
        }}
      >
        <div
          className="absolute inset-x-[0.5cqw] bg-casDim"
          style={{ top: `${(top / height) * 100}%`, height: `${(view / height) * 100}%` }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            const y0 = e.clientY;
            const s0 = target.scrollTop;
            const px = track.current?.clientHeight || 1;
            const move = (ev: PointerEvent) => (target.scrollTop = s0 + ((ev.clientY - y0) * height) / px);
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
        />
      </div>
      <button type="button" tabIndex={-1} onMouseDown={(e) => e.preventDefault()} onClick={() => step(view / 4)} className="flex h-[3.2cqw] items-center justify-center text-casInk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 hover:opacity-90 active:opacity-80 disabled:opacity-50 disabled:pointer-events-none">
        <Tri up={false} className="w-[2cqw]" />
      </button>
    </div>
  );
}

/**
 * A menu's blue ▲ or ▼ when rows lie above or below what shows, as on the
 * handheld. Put "up" first and "down" last among the scrolling list's
 * children: each takes no room and sticks to its edge over the rows.
 */
export function MoreArrow({ dir }: { dir: "up" | "down" }) {
  const [el, setEl] = useState<HTMLElement | null>(null);
  const { top, height, view } = useScrollMetrics(el?.parentElement ?? null);
  const show = dir === "up" ? top > 1 : top + view < height - 1;
  return (
    <span ref={setEl} aria-hidden data-more className={cn("pointer-events-none sticky z-10 block h-0", dir === "up" ? "top-0" : "bottom-0")}>
      {/* Always laid out (hidden when there's nothing more), so the menu can measure it to keep the selected row clear. */}
      <span
        className={cn(
          "absolute inset-x-0 flex h-[3.6cqw] items-center justify-center bg-casScreen text-casSelect",
          dir === "up" ? "top-0" : "bottom-0",
          !show && "invisible",
        )}
      >
        <Tri up={dir === "up"} className="w-[3cqw]" />
      </span>
    </span>
  );
}
