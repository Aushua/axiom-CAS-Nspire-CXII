// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The theme switcher: a drawer from the right edge, beside the calculator
 * rather than over it (the shell moves the calculator aside for it, as it does
 * for an add-on's panel). Picking a theme redraws the page at once, so the
 * student sees the real thing behind the drawer, not a picture of it. Nothing
 * reloads and the engine never notices.
 *
 * Each row carries a small diagram of where that theme puts the bar and the
 * keys, drawn in the theme's own colours: a theme changes the layout as well
 * as the palette, so a swatch alone wouldn't say what it does.
 */
import { useEffect, useRef } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Palette, X } from "lucide-react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Button } from "@/components/motion/button/base";
import { cue } from "../sound";
import { THEMES, THEME_IDS, type Preview, type ThemeId } from "./themes";

/** A theme's layout at a glance: the page, the screen and keys, and where its bar sits. */
function Diagram({ p }: { p: Preview }) {
  const beside = p.keys === "beside";
  return (
    <div aria-hidden className="relative h-14 w-20 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/10 ring-inset" style={{ background: p.page }}>
      {/* The screen, and the keys beside it or under it. */}
      <div className="absolute rounded-[2px] bg-white/85" style={{ left: 8, right: beside ? 20 : 8, top: 10, bottom: beside ? 10 : 22 }} />
      <div className="absolute flex gap-[2px] rounded-[2px] p-[2px]" style={{ background: p.key, ...(beside ? { left: 61, right: 8, top: 10, bottom: 10, flexDirection: "column" } : { left: 8, right: 8, top: 35, bottom: 12, flexDirection: "row" }) }}>
        {[0, 1, 2, 3].map((n) => (
          <span key={n} className="flex-1 rounded-[1px] bg-black/25" />
        ))}
      </div>
      {/* The bar: the theme's own accent, where that theme puts it. */}
      {p.bar === "under" && <span className="absolute right-2 bottom-[3px] left-2 h-[3px] rounded-[1px]" style={{ background: p.accent }} />}
      {p.bar === "above" && <span className="absolute top-[3px] right-2 left-2 h-[3px] rounded-[1px]" style={{ background: p.accent }} />}
      {p.bar === "dock" && <span className="absolute bottom-[3px] left-1/2 h-[5px] w-8 -translate-x-1/2 rounded-full" style={{ background: p.accent }} />}
      {p.bar === "island" && <span className="absolute top-[2px] left-1/2 h-[5px] w-7 -translate-x-1/2 rounded-full" style={{ background: p.accent }} />}
      {p.bar === "header" && <span className="absolute inset-x-0 top-0 h-[6px] rounded-none" style={{ background: p.accent }} />}
      {p.bar === "rail" && <span className="absolute top-1/2 left-[2px] h-7 w-[4px] -translate-y-1/2 rounded-full" style={{ background: p.accent }} />}
    </div>
  );
}

export function ThemePanel({ open, onClose, theme, onPick }: { open: boolean; onClose: () => void; theme: ThemeId; onPick: (id: ThemeId) => void }) {
  const reduce = useReducedMotion();
  const heading = useRef<HTMLHeadingElement>(null);
  // A drawer opened: screen readers start at its name.
  useEffect(() => {
    if (open) heading.current?.focus();
  }, [open]);
  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          role="dialog"
          aria-modal="false"
          aria-label="Theme switcher"
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 424 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: 424 }}
          transition={{ x: { type: "spring", duration: 0.42, bounce: 0 }, opacity: { duration: 0.2 } }}
          onKeyDown={(e) => {
            if (e.key === "Escape" && !e.defaultPrevented) {
              e.stopPropagation();
              cue("close");
              onClose();
            }
          }}
          className="dark fixed inset-x-3 bottom-3 z-40 flex h-[min(42vh,24rem)] flex-col overflow-hidden rounded-3xl border border-white/[0.08] bg-[#141414]/95 font-sans text-foreground shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05),0_4px_24px_-4px_rgba(0,0,0,0.5),0_40px_80px_-32px_rgba(0,0,0,0.8)] backdrop-blur-xl lg:inset-x-auto lg:top-3 lg:right-3 lg:h-auto lg:w-[min(380px,calc(100vw-24px))]"
        >
          <header className="flex items-start gap-3 border-b border-white/[0.06] px-4 py-3.5">
            <span aria-hidden className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[0.6rem] bg-linear-to-br from-[#3b5f8f] to-[#7a5288] text-white">
              <Palette size={16} strokeWidth={1.9} />
            </span>
            <div className="mr-auto min-w-0">
              <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold tracking-[-0.01em] focus:outline-none">
                Theme switcher
              </h2>
              <p className="text-xs text-muted-foreground">Pick a look; the calculator changes as you pick.</p>
            </div>
            <Button variant="ghost" size="icon" aria-label="Done choosing a theme" onClick={() => (cue("close"), onClose())} className="[&_svg]:size-4">
              <X />
            </Button>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            <ul role="radiogroup" aria-label="Theme" className="grid gap-2">
              {THEME_IDS.map((id) => {
                const t = THEMES[id];
                const on = id === theme;
                return (
                  <li key={id}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => {
                        if (on) return;
                        cue("select");
                        onPick(id);
                      }}
                      className={`flex w-full items-center gap-3 rounded-2xl border p-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-focus/60 ${
                        on ? "border-white/25 bg-white/[0.07]" : "border-white/[0.07] bg-white/[0.02] hover:border-white/15 hover:bg-white/[0.05]"
                      }`}
                    >
                      <Diagram p={t.preview} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="text-sm font-medium">{t.name}</span>
                          {on && <Check size={13} aria-hidden className="text-emerald-400" />}
                        </span>
                        <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{t.blurb}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <footer className="flex items-center gap-2 border-t border-white/[0.06] px-4 py-3">
            <AnimatedBadge status="info" size="sm" contentKey={theme}>
              {THEMES[theme].name}
            </AnimatedBadge>
            <span className="text-xs text-muted-foreground">Saved in this browser.</span>
            <Button size="sm" variant="secondary" className="ml-auto" onClick={() => (cue("close"), onClose())}>
              Done
            </Button>
          </footer>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
