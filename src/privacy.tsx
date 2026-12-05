// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * /privacy: Axiom's privacy notice. The plain-language summary comes first,
 * then the statement itself (PRIVACY.md, the one that counts), drawn in the
 * same reading style as What's new. The address is read, not routed: the host
 * rewrites /privacy to this one page (public/_redirects) and main.tsx picks
 * the page from the path (route.ts).
 */
import * as React from "react";
import { useEffect } from "react";
import { ArrowLeft, CloudOff, KeyRound, Laptop, Scale, WifiOff, type LucideIcon } from "lucide-react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { ButtonLink } from "@/components/motion/button/base";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/motion/card";
import { cn } from "@/lib/utils";
import { appHref } from "./route";
import statement from "../PRIVACY.md?raw";

/** The day the notice last changed, written out; PRIVACY.md says the same. */
const UPDATED = "5 December 2026";

// The statement is long and Streamdown brings the maths renderer with it, so it
// arrives after the summary, which is plain React.
const LazyMarkdown = React.lazy(() => import("@/components/markdown").then((m) => ({ default: m.Markdown })));

/** The summary: one plain sentence each, no jargon, in the order a reader asks the questions. */
const SHORT: [LucideIcon, string, string][] = [
  [Laptop, "Your work stays on your device", "Documents, settings and chats are saved in this browser. They are never uploaded, and there is no account."],
  [WifiOff, "No tracking, no ads, no cookies", "Axiom counts nothing, profiles nobody and shows no advertising. There is no analytics code to switch off."],
  [KeyRound, "Only what you choose goes online", "The assistant talks only to the AI provider you pick, with your own key, and packs download from GitHub; both are off until you turn them on. The release notes come from GitHub too, and carry nothing about you."],
  [Scale, "You decide what is kept", "Delete a document, a chat or everything at once, at any time. Nothing is held on a server we could lose."],
];

/** The statement's markdown, in the reading style of What's new. */
const PROSE =
  "text-[15px] leading-[1.7] text-neutral-300 [&_p]:my-0 [&_p+p]:mt-4 [&_ul+p]:mt-4 [&_p+ul]:mt-3 [&_h2]:mt-9 [&_h2]:mb-3 [&_h2]:text-[19px] [&_h2]:font-semibold [&_h2]:tracking-[-0.015em] [&_h2]:text-neutral-100 [&_h3]:mt-6 [&_h3]:mb-2 [&_h3]:text-[15px] [&_h3]:font-semibold [&_h3]:text-neutral-200 [&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-5 [&_li]:my-1.5 [&_li]:marker:text-neutral-600 [&_strong]:font-semibold [&_strong]:text-neutral-100 [&_a]:text-sky-300 [&_a]:underline [&_a]:decoration-sky-300/40 [&_a]:underline-offset-2 [&_hr]:my-8 [&_hr]:border-white/10 [&_code]:rounded [&_code]:bg-white/[0.07] [&_code]:px-1 [&_code]:py-px [&_code]:text-[0.92em]";

export function PrivacyPage() {
  useEffect(() => {
    const was = document.title;
    document.title = "Privacy · Axiom";
    return () => {
      document.title = was;
    };
  }, []);
  const back = appHref(location.pathname);
  return (
    <article className="w-full max-w-2xl pb-8 font-sans">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ButtonLink href={back} variant="ghost" size="sm" className="-ml-2.5 text-neutral-400 hover:text-neutral-100">
          <ArrowLeft size={14} aria-hidden className="mr-1.5" />
          Back to Axiom
        </ButtonLink>
        <AnimatedBadge status="success" size="sm" icon={<CloudOff size={12} aria-hidden />}>
          No tracking · No account
        </AnimatedBadge>
      </div>

      <h1 className="mt-6 text-[28px] leading-tight font-bold tracking-[-0.02em] text-ink">Privacy</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-neutral-400">Last updated {UPDATED}.</p>

      <Card className="mt-6 border-white/10 bg-white/[0.03]">
        <CardHeader>
          <CardTitle as="h2" className="text-[15px] text-neutral-100">
            The short version
          </CardTitle>
          <p className="text-[13px] leading-relaxed text-neutral-500">
            Axiom is a calculator, not a service: there is no account, and no server of ours holds your work.
          </p>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-3">
            {SHORT.map(([Icon, title, body]) => (
              <li key={title} className="flex gap-3">
                <span aria-hidden className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  <Icon size={14} />
                </span>
                <span>
                  <span className="block text-[14px] font-medium text-neutral-100">{title}</span>
                  <span className="block text-[13px] leading-relaxed text-neutral-400">{body}</span>
                </span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <h2 className="mt-10 mb-1 text-[12px] font-semibold tracking-[0.08em] text-neutral-500 uppercase">The full notice</h2>
      <section aria-label="The full privacy notice" className={cn("mt-4", PROSE)}>
        <React.Suspense fallback={<p className="whitespace-pre-wrap">{statement}</p>}>
          <LazyMarkdown>{statement}</LazyMarkdown>
        </React.Suspense>
      </section>
    </article>
  );
}
