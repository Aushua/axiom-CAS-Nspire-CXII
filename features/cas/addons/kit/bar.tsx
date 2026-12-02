// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * An add-on's bar (the "bar" permission): a small floating strip at the
 * bottom centre of the window (or the top, for a quiz, so it never covers the
 * calculator's entry line), over the page rather than on the calculator's
 * screen, for controls that should stay in view without a panel: Lessons'
 * player. AddonGlow is the light round the window's edge while an add-on is
 * working the calculator, so the student can see it isn't them.
 */
import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

export function AddonBar({ open, label, className, position = "bottom", children }: { open: boolean; label: string; className?: string; position?: "top" | "bottom"; children: ReactNode }) {
  const top = position === "top";
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.section
          role="region"
          aria-label={label}
          initial={{ opacity: 0, y: top ? -16 : 16, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: { type: "spring", duration: 0.4, bounce: 0.2 } }}
          exit={{ opacity: 0, y: top ? -12 : 12, scale: 0.98, transition: { duration: 0.15 } }}
          className={cn(
            "dark fixed left-1/2 z-50 w-[min(560px,calc(100vw-24px))] -translate-x-1/2 rounded-2xl border border-white/[0.08] bg-[#141414]/95 font-sans text-foreground shadow-2xl shadow-black/40 backdrop-blur-xl",
            top ? "top-3" : "bottom-3",
            className,
          )}
        >
          {children}
        </motion.section>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** A soft, breathing light round the window's edge while on (still when the student asks for less motion). */
export function AddonGlow({ on, colour = "168 85 247" }: { on: boolean; colour?: string }) {
  const still = useReducedMotion();
  return createPortal(
    <AnimatePresence>
      {on && (
        <motion.div
          aria-hidden
          className="pointer-events-none fixed inset-0 z-40"
          style={{ boxShadow: `inset 0 0 0 2px rgb(${colour} / 0.55), inset 0 0 48px rgb(${colour} / 0.35)` }}
          initial={{ opacity: 0 }}
          animate={still ? { opacity: 0.8 } : { opacity: [0.45, 1, 0.45], transition: { duration: 2.2, repeat: Infinity, ease: "easeInOut" } }}
          exit={{ opacity: 0, transition: { duration: 0.3 } }}
        />
      )}
    </AnimatePresence>,
    document.body,
  );
}
