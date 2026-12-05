// SPDX-License-Identifier: GPL-3.0-or-later
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
// The screen's maths faces (math/font.ts): src/fonts-math.css names each
// family's latin and greek faces, roman and italic, so switching is just CSS.
import "./fonts-math.css";
import "@fontsource-variable/source-sans-3";
import "@fontsource-variable/outfit";
import "./index.css";
import { CasApp } from "@/features/cas";
import { Toaster } from "@/features/cas/toast";
import { TooltipProvider } from "@/components/motion/tooltip";
import { registerOffline } from "./offline";
import { installed } from "@/features/cas/addons/registry";
import { listenForInstall } from "./install";
import { PrivacyPage } from "./privacy";
import { isPrivacy } from "./route";

listenForInstall();

// The calculator and its privacy notice are the whole site (route.ts): the
// host rewrites /privacy to this page, and the path picks which one draws.
const privacy = isPrivacy(location.pathname);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Every animation follows the system's reduced-motion setting. */}
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
      <main className={privacy ? "relative mx-auto flex min-h-dvh w-full max-w-4xl flex-col items-start px-4 py-6 sm:px-6" : "relative flex min-h-dvh flex-col items-center justify-center px-3 py-5 sm:px-6"}>
        {privacy ? <PrivacyPage /> : <h1 className="sr-only">Axiom calculator</h1>}
        {privacy ? null : <CasApp />}
      </main>
      <Toaster />
      </TooltipProvider>
    </MotionConfig>
  </StrictMode>,
);

registerOffline(installed);
