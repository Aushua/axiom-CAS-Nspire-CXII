// SPDX-License-Identifier: GPL-3.0-or-later
// The feedback board's build: the page (React, Tailwind, Axiom's beUI components through @/) and
// the Worker, together through Cloudflare's Vite plugin, so `vite` runs both locally with D1 and R2.
import { fileURLToPath } from "node:url";
import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const here = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig({
  root: here,
  server: { port: 5175 },
  plugins: [react(), tailwindcss(), cloudflare({ configPath: `${here}wrangler.jsonc` })],
  resolve: { alias: { "@": fileURLToPath(new URL("..", import.meta.url)) } },
});
