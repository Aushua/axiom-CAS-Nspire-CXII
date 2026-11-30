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

listenForInstall();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* Every animation follows the system's reduced-motion setting. */}
    <MotionConfig reducedMotion="user">
      <TooltipProvider>
      <main className="relative flex min-h-dvh flex-col items-center justify-center px-3 py-5 sm:px-6">
        <h1 className="sr-only">Axiom calculator</h1>
        <CasApp />
      </main>
      <Toaster />
      </TooltipProvider>
    </MotionConfig>
  </StrictMode>,
);

registerOffline(installed);
