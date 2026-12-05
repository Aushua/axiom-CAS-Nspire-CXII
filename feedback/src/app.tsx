// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The feedback board (feedback.useaxiom.app): Feature requests and Roadmap,
 * a page per request, and /admin, where the maintainer signs in as Axiom.
 * Nothing links to /admin; the header only changes once you're signed in.
 */
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, LogOut } from "lucide-react";
import { Button, ButtonLink } from "@/components/motion/button/base";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { api } from "./api";
import { AdminPage } from "./admin";
import { Board } from "./board";
import { PostView } from "./post";
import { Roadmap } from "./roadmap";
import { navigate, useRoute, type Route } from "./router";
import { ICON_URL } from "./ui";

const TABS = [
  { href: "/", label: "Feature requests", match: (r: Route) => r.page === "board" || r.page === "post" },
  { href: "/roadmap", label: "Roadmap", match: (r: Route) => r.page === "roadmap" },
];

const TITLES: Record<Route["page"], string> = { board: "Feature requests", roadmap: "Roadmap", post: "Feature request", admin: "Sign in" };

export function App() {
  const route = useRoute();
  const [admin, setAdmin] = useState(false);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  useEffect(() => {
    api.me().then(
      (r) => {
        setAdmin(r.admin);
        setSiteKey(r.turnstile);
      },
      () => {},
    );
  }, []);
  useEffect(() => {
    document.title = `${TITLES[route.page]} · Axiom Feedback`;
  }, [route.page]);

  const signOut = async () => {
    try {
      await api.logout();
      setAdmin(false);
      toast("Signed out.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-4 pt-6 pb-10 font-sans sm:px-6">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-4">
        <a href="/" onClick={navigate("/")} className="flex items-center gap-2.5 rounded-lg text-[15px] font-semibold text-neutral-100 active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus">
          <img src={ICON_URL} alt="" width={28} height={28} className="size-7 rounded-lg" />
          Axiom
          <span className="font-normal text-neutral-400">Feedback</span>
        </a>
        <nav aria-label="Board" className="order-last flex w-full gap-1 sm:order-none sm:w-auto">
          {TABS.map((t) => {
            const active = t.match(route);
            return (
              <a
                key={t.href}
                href={t.href}
                onClick={navigate(t.href)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative rounded-md px-3 py-2 text-[14px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-focus active:opacity-80",
                  active ? "text-neutral-50" : "text-neutral-400 hover:text-neutral-200",
                )}
              >
                {t.label}
                {active && (
                  <motion.span layoutId="tab" aria-hidden className="absolute inset-x-3 -bottom-px h-0.5 rounded-full bg-focus" transition={{ type: "spring", mass: 0.8, stiffness: 320, damping: 28 }} />
                )}
              </a>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {admin && (
            <>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-focus/10 py-1 pr-3 pl-2 text-[13px] font-medium text-focus">
                <img src={ICON_URL} alt="" className="size-4 rounded" />
                Signed in as Axiom
              </span>
              <Button variant="ghost" size="sm" onClick={signOut} className="text-neutral-400 hover:text-neutral-100">
                <LogOut size={14} aria-hidden />
                Sign out
              </Button>
            </>
          )}
          {!admin && (
            <ButtonLink href="https://useaxiom.app" variant="ghost" size="sm" className="text-neutral-400 hover:text-neutral-100">
              Open Axiom
              <ArrowUpRight size={14} aria-hidden />
            </ButtonLink>
          )}
        </div>
      </header>

      <main className="mt-10 flex-1">
        {route.page === "board" && <Board admin={admin} siteKey={siteKey} />}
        {route.page === "roadmap" && <Roadmap admin={admin} />}
        {route.page === "post" && <PostView key={route.id} id={route.id} admin={admin} />}
        {route.page === "admin" && <AdminPage admin={admin} onChange={setAdmin} />}
      </main>

      <footer className="mt-16 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-6 text-[13px] text-neutral-400">
        <span>Axiom is an independent project, not made, approved or endorsed by Texas Instruments.</span>
        <a href="https://useaxiom.app/privacy" className="rounded transition-colors hover:text-neutral-300 focus-visible:outline-2 focus-visible:outline-focus">
          Privacy
        </a>
      </footer>
    </div>
  );
}
