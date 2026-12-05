// SPDX-License-Identifier: GPL-3.0-or-later
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { MotionConfig } from "motion/react";
import "@fontsource-variable/outfit";
import "./index.css";
import { Toaster } from "@/features/cas/toast";
import { App } from "./app";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <MotionConfig reducedMotion="user">
      <App />
      <Toaster />
    </MotionConfig>
  </StrictMode>,
);
