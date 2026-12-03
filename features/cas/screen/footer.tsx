// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The foot of the page: Axiom's mark and name, who made it (nobody at Texas
 * Instruments), and the way to the privacy notice (src/privacy.tsx). Quiet by
 * design: two short lines under the calculator, so it never competes with the
 * work on screen. Its colours are the theme's ink (--color-ink), so a light
 * theme such as Paper reads it too. The mark isn't a link: the calculator has
 * no address of its own to return to.
 */
import { ShieldCheck } from "lucide-react";
import { privacyHref } from "@/src/route";

export function Footer() {
  return (
    <footer className="mt-6 flex w-full flex-col gap-2 px-1 text-[12px] text-ink/60">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="flex items-center gap-2">
          <img src="icon.svg" alt="" width={16} height={16} className="size-4 rounded-[4px] opacity-80" />
          <span className="font-medium tracking-[-0.01em] text-ink/85">Axiom</span>
          <span className="max-sm:hidden">Free software, no account, no tracking</span>
        </span>
        <a
          href={privacyHref(location.pathname)}
          className="flex items-center gap-1.5 rounded-md underline-offset-4 transition-colors hover:text-ink hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus active:opacity-80 aria-disabled:opacity-50 aria-disabled:pointer-events-none motion-reduce:transition-none"
        >
          <ShieldCheck size={13} aria-hidden />
          Privacy
        </a>
      </div>
      <p className="text-ink/45">An independent project, not made, approved or endorsed by Texas Instruments.</p>
    </footer>
  );
}
