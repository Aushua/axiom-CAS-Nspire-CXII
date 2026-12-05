// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The feedback board (feedback.useaxiom.app): Feedback (bug reports, feature
 * requests and general enquiries, tagged) and Roadmap, a page per post, and /admin, where the maintainer signs in as Axiom.
 * Nothing links to /admin; the header only changes once you're signed in.
 */
import { Suspense, lazy, useEffect, useState } from "react";
import { motion } from "motion/react";
import { ArrowUpRight, LogOut } from "lucide-react";
import { Button, ButtonLink } from "@/components/motion/button/base";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { api } from "./api";
import { AdminPage } from "./admin";
import { Board } from "./board";
import { PostView } from "./post";
import { navigate, useRoute, type Route } from "./router";
import { ICON_URL, SQUARE } from "./ui";

// The roadmap brings dnd kit, which nothing else needs, so it loads on its own.
const Roadmap = lazy(() => import("./roadmap").then((m) => ({ default: m.Roadmap })));

const TABS = [
  { href: "/", label: "Feedback", match: (r: Route) => r.page === "board" || r.page === "post" },
  { href: "/roadmap", label: "Roadmap", match: (r: Route) => r.page === "roadmap" },
];

const TITLES: Record<Route["page"], string> = { board: "Feedback", roadmap: "Roadmap", post: "Post", admin: "Sign in" };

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
    <div className="flex min-h-dvh flex-col font-sans">
      <header className="border-b border-border">
        <div className="mx-auto flex h-14 w-full max-w-5xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
          <a href="/" onClick={navigate("/")} className="flex items-center gap-2 rounded-md text-[14px] font-semibold text-neutral-100 active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-focus">
            <img src={ICON_URL} alt="" width={24} height={24} className="size-6 rounded-md" />
            Axiom
            <span className="hidden font-normal text-neutral-400 sm:inline">Feedback</span>
          </a>
          <nav aria-label="Board" className="flex h-full gap-1">
            {TABS.map((t) => {
              const active = t.match(route);
              return (
                <a
                  key={t.href}
                  href={t.href}
                  onClick={navigate(t.href)}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-full items-center px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus active:opacity-80",
                    active ? "text-neutral-50" : "text-neutral-400 hover:text-neutral-200",
                  )}
                >
                  {t.label}
                  {active && (
                    <motion.span layoutId="tab" aria-hidden className="absolute inset-x-2.5 -bottom-px h-px bg-focus" transition={{ type: "spring", mass: 0.8, stiffness: 320, damping: 28 }} />
                  )}
                </a>
              );
            })}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {admin ? (
              <>
                <span className="hidden items-center gap-1.5 text-[13px] font-medium text-focus sm:inline-flex">
                  <img src={ICON_URL} alt="" className="size-4 rounded-[4px]" />
                  Signed in as Axiom
                </span>
                <Button variant="ghost" size="sm" onClick={signOut} className={cn(SQUARE, "text-neutral-400 hover:text-neutral-100")}>
                  <LogOut size={14} aria-hidden />
                  Sign out
                </Button>
              </>
            ) : (
              <ButtonLink href="https://useaxiom.app" variant="ghost" size="sm" className={cn(SQUARE, "whitespace-nowrap text-neutral-400 hover:text-neutral-100")}>
                Open Axiom
                <ArrowUpRight size={14} aria-hidden />
              </ButtonLink>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-8 pb-16 sm:px-6">
        {route.page === "board" && <Board admin={admin} siteKey={siteKey} />}
        {route.page === "roadmap" && (
          <Suspense fallback={null}>
            <Roadmap admin={admin} />
          </Suspense>
        )}
        {route.page === "post" && <PostView key={route.id} id={route.id} admin={admin} />}
        {route.page === "admin" && <AdminPage admin={admin} onChange={setAdmin} />}
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-[12px] text-neutral-400 sm:px-6">
          <span>Axiom is an independent project, not made, approved or endorsed by Texas Instruments.</span>
          <a href="https://useaxiom.app/privacy" className="rounded transition-colors hover:text-neutral-200 focus-visible:outline-2 focus-visible:outline-focus">
            Privacy
          </a>
        </div>
      </footer>
    </div>
  );
}
