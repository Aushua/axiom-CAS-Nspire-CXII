// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * An add-on's side panel: the same drawer as the Assistant's, from the right
 * edge beside the calculator (the shell moves the calculator aside for it),
 * with the add-on's tile, its name, header actions and a close button. As tall
 * as what's in it, up to the window, so a short add-on leaves no empty block.
 * Escape closes it unless something inside used the key. Several can be open
 * (FloatingPanel): each is dragged by its header and resized from its edges,
 * the one touched last sits in front, and Minimise shrinks it into the
 * shell's tab for it along the bottom (PanelWindow).
 */
import { createContext, useContext, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { AnimatePresence, animate, motion, useDragControls, useMotionValue } from "motion/react";
import { MinusIcon, XIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Tooltip } from "@/components/motion/tooltip";
import { cn } from "@/lib/utils";
import { cue } from "../../sound";
import { pref, setPref } from "../../state/persist";

/**
 * Given by the shell around each add-on: whether its panel is minimised to a
 * tab, how to minimise it, and dock: how far in from the window's right edge
 * the panel reaches while it's still in its place there (0 once it's dragged
 * away), so the calculator can make room for it.
 */
export const PanelWindow = createContext({ minimized: false, minimize: () => {}, dock: (_px: number) => {} });

/** Minimise this add-on's panel (for its header's button). */
export function useMinimize() {
  const { minimize } = useContext(PanelWindow);
  return () => (cue("close"), minimize());
}

// Which open panel is in front, and how many are open (each new one opens a step to the left of the last).
let front = "";
let live = 0;
const fronts = new Set<() => void>();
const subscribe = (f: () => void) => (fronts.add(f), () => void fronts.delete(f));
const raise = (id: string) => {
  if (front === id) return;
  front = id;
  fronts.forEach((f) => f());
};

const MIN_W = 300;
const MIN_H = 160;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
// The resize grips: which way each edge or corner grows the panel (x, y).
const GRIPS = [
  [-1, 0, "inset-y-4 -left-1 w-2 cursor-ew-resize"],
  [1, 0, "inset-y-4 -right-1 w-2 cursor-ew-resize"],
  [0, -1, "inset-x-4 -top-1 h-2 cursor-ns-resize"],
  [0, 1, "inset-x-4 -bottom-1 h-2 cursor-ns-resize"],
  [-1, -1, "-top-1 -left-1 size-4 cursor-nwse-resize"],
  [1, -1, "-top-1 -right-1 size-4 cursor-nesw-resize"],
  [-1, 1, "-bottom-1 -left-1 size-4 cursor-nesw-resize"],
  [1, 1, "-right-1 -bottom-1 size-4 cursor-nwse-resize"],
] as const;

/**
 * A side panel as a window. Dragged by its <header> (not its buttons or
 * fields), resized from any edge or corner (the size and place last for the
 * session), raised when touched, and minimised through PanelWindow by
 * shrinking towards the tab in the bottom-right corner. tall: the window's
 * full height, as the Assistant's chat is. maxWidth: as wide as its content
 * is still worth reading at.
 */
export function FloatingPanel({
  open,
  label,
  onEscape,
  tall,
  maxWidth = 760,
  children,
}: {
  open: boolean;
  label: string;
  onEscape: (e: KeyboardEvent) => void;
  tall?: boolean;
  maxWidth?: number;
  children: ReactNode;
}) {
  const id = useId();
  const drag = useDragControls();
  const bounds = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [size, setSize] = useState<{ w?: number; h?: number }>({});
  const [offset, setOffset] = useState(0);
  const [origin, setOrigin] = useState("100% 100%");
  const atFront = useSyncExternalStore(subscribe, () => front === id);
  const { minimized, dock } = useContext(PanelWindow);
  // In its place: not dragged sideways (up and down along the edge keeps it there). Measured without the drag's transform.
  const report = () => {
    const r = box.current?.getBoundingClientRect();
    dock(r && Math.abs(x.get()) < 1 ? Math.round(innerWidth - r.left + x.get()) : 0);
  };
  useLayoutEffect(() => {
    if (open) report();
    else dock(0);
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!open) return;
    setOffset(live++ * 32);
    return () => void live--;
  }, [open]);
  useEffect(() => {
    if (open && !minimized) raise(id);
  }, [open, minimized, id]);
  // Shrink towards the tabs (and grow back out of them), wherever the panel was dragged to.
  useLayoutEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (minimized && r) setOrigin(`${innerWidth - 80 - r.left}px ${innerHeight - r.top}px`);
  }, [minimized]);

  const resize = (gx: number, gy: number) => (e: PointerEvent) => {
    if (e.button !== 0 || !box.current) return;
    e.preventDefault();
    e.stopPropagation();
    const r = box.current.getBoundingClientRect();
    const start = { px: e.clientX, py: e.clientY, x: x.get(), y: y.get() };
    const move = (m: globalThis.PointerEvent) => {
      const w = gx ? clamp(r.width + gx * (m.clientX - start.px), MIN_W, Math.min(maxWidth, innerWidth - 24)) : r.width;
      const h = gy ? clamp(r.height + gy * (m.clientY - start.py), MIN_H, innerHeight - 24) : r.height;
      setSize((s) => ({ w: gx ? w : s.w, h: gy ? h : s.h }));
      // The panel hangs from its top right corner, so growing from the right or the top moves it to keep the far edge still.
      if (gx > 0) x.set(start.x + w - r.width);
      if (gy < 0) y.set(start.y - (h - r.height));
    };
    const up = () => {
      report();
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
    };
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
  };

  return (
    <>
      <div ref={bounds} aria-hidden className="pointer-events-none fixed inset-3" />
      <AnimatePresence>
        {open && (
          <motion.div
            ref={box}
            drag
            dragControls={drag}
            dragListener={false}
            dragMomentum={false}
            dragElastic={0}
            dragConstraints={bounds}
            onPointerDownCapture={() => raise(id)}
            // Let go near the right edge and it settles back into its place there.
            onDragEnd={() => {
              if (Math.abs(x.get()) < 48) animate(x, 0, { type: "spring", duration: 0.3, bounce: 0 }).then(report);
              else report();
            }}
            onPointerDown={(e) => {
              const t = e.target as Element;
              if (t.closest("header") && !t.closest("button, a, input, select, textarea, [role=combobox]")) drag.start(e);
            }}
            style={{ x, y, zIndex: atFront ? 41 : 40, marginRight: offset, width: size.w, height: size.h }}
            className={cn(
              "fixed top-3 right-3 flex max-h-[calc(100dvh-24px)] w-[min(400px,calc(100vw-24px))] max-w-[calc(100vw-24px)] flex-col",
              tall && "bottom-3",
              minimized && "pointer-events-none",
            )}
          >
            <motion.aside
              aria-label={label}
              // A drawer from the right edge, on a spring so a quick open-and-close reverses from where it is.
              // Opacity runs quicker beside it, and is what's left when the system asks for reduced motion.
              initial={{ opacity: 0, x: 424 }}
              animate={
                minimized
                  ? { opacity: 0, x: 0, scale: 0.1, transition: { scale: { type: "spring", duration: 0.4, bounce: 0 }, opacity: { duration: 0.3, ease: "easeIn" } }, transitionEnd: { visibility: "hidden" } }
                  : { opacity: 1, x: 0, scale: 1, visibility: "visible", transition: { x: { type: "spring", duration: 0.5, bounce: 0 }, scale: { type: "spring", duration: 0.45, bounce: 0.12 }, opacity: { duration: 0.2, ease: "easeOut" } } }
              }
              exit={{ opacity: 0, x: 424, transition: { x: { type: "spring", duration: 0.35, bounce: 0 }, opacity: { duration: 0.3, ease: "easeOut" } } }}
              onKeyDown={(e) => {
                if (e.key === "Escape" && !e.defaultPrevented) onEscape(e);
              }}
              style={{ transformOrigin: origin }}
              className="dark flex min-h-0 flex-auto flex-col overflow-hidden rounded-3xl border border-white/[0.08] bg-[#141414]/95 font-sans text-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_4px_24px_-4px_rgba(0,0,0,0.5),0_40px_80px_-32px_rgba(0,0,0,0.8)] backdrop-blur-xl [&>header]:cursor-grab [&>header]:touch-none [&>header]:select-none [&>header]:active:cursor-grabbing"
            >
              {children}
            </motion.aside>
            {!minimized && GRIPS.map(([gx, gy, at]) => <div key={at} aria-hidden onPointerDown={resize(gx, gy)} className={cn("absolute touch-none", at)} />)}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

/**
 * A tip the student can put away for good (the ✕), kept in this browser.
 * id: unique across add-ons, as "<add-on>.<what>".
 */
export function PanelHint({ id, icon: Icon, children }: { id: string; icon: LucideIcon; children: ReactNode }) {
  const [shown, setShown] = useState(() => !pref<string[]>("hintsDismissed", []).includes(id));
  return (
    <AnimatePresence initial={false}>
      {shown && (
        <motion.div exit={{ opacity: 0, height: 0, transition: { duration: 0.2, ease: "easeOut" } }} className="overflow-hidden">
          <p className="max-w-prose flex items-start gap-2 rounded-xl bg-muted/50 py-2 pr-1.5 pl-3 text-xs leading-relaxed text-muted-foreground max-w-prose">
            <Icon size={14} aria-hidden className="mt-0.5 shrink-0" />
            <span className="flex-1">{children}</span>
            <button
              type="button"
              aria-label="Dismiss this tip"
              onClick={() => {
                cue("close");
                setPref("hintsDismissed", [...pref<string[]>("hintsDismissed", []), id]);
                setShown(false);
              }}
              className="grid size-5 shrink-0 place-items-center rounded-md transition-colors hover:bg-white/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-focus/60 focus-visible:outline-none disabled:opacity-50 disabled:pointer-events-none"
            >
              <XIcon size={12} />
            </button>
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function PanelAction({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <Tooltip content={label} side="bottom">
      <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} className="[&_svg]:size-4">
        {children}
      </Button>
    </Tooltip>
  );
}

/**
 * A panel's empty or failed state, so every add-on says the same thing the
 * same way: an icon, what happened, and what to do about it.
 */
export function PanelNotice({ icon: Icon, title, body, action }: { icon: LucideIcon; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-1.5 px-6 py-12 text-center">
      <span aria-hidden className="mb-1 grid size-11 place-items-center rounded-2xl bg-white/[0.05] text-muted-foreground">
        <Icon size={20} />
      </span>
      <p className="text-sm font-medium">{title}</p>
      {body && <p className="max-w-[26ch] text-xs leading-relaxed text-muted-foreground">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function AddonPanel({
  open,
  title,
  subtitle,
  icon: Icon,
  tint,
  onClose,
  actions,
  maxWidth,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: ReactNode;
  icon: LucideIcon;
  /** The add-on's tile colours (registry.ts). */
  tint: string;
  onClose: () => void;
  actions?: ReactNode;
  /** How wide the panel may be resized, when wider is no use to what's in it. */
  maxWidth?: number;
  children: ReactNode;
}) {
  const close = () => {
    cue("close");
    onClose();
  };
  const minimize = useMinimize();
  return (
    <FloatingPanel open={open} label={title} onEscape={close} {...(maxWidth ? { maxWidth } : {})}>
      <header className="flex items-center gap-2.5 border-b border-white/[0.06] py-2.5 pr-2 pl-3">
        <span aria-hidden className={cn("grid size-8 shrink-0 place-items-center rounded-[0.6rem] bg-linear-to-br text-white", tint)}>
          <Icon size={16} strokeWidth={1.9} />
        </span>
        <div className="mr-auto min-w-0">
          <h2 className="text-sm font-semibold tracking-[-0.01em]">{title}</h2>
          {subtitle && <div className="truncate text-xs text-muted-foreground">{subtitle}</div>}
        </div>
        {actions}
        <PanelAction label={`Minimise ${title}`} onClick={minimize}>
          <MinusIcon />
        </PanelAction>
        <PanelAction label={`Close ${title}`} onClick={close}>
          <XIcon />
        </PanelAction>
      </header>
      {/* A container, so an add-on's layout can follow the panel's width as it's resized (@md:, @xl: …). */}
      <div className="@container min-h-0 overflow-y-auto">{children}</div>
    </FloatingPanel>
  );
}
