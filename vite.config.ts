import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { ADDON_ENTRY, finishPrecache } from "./scripts/precache.mjs";

// base "./" so the build works from any folder or subpath (GitHub Pages, a file share).
// Cross-origin isolation, so Python's live keys, input() and Break can use
// SharedArrayBuffer. Static hosts that can't set headers get the same from
// the service worker (public/sw.js), which also keeps the app for offline use.
const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };

/** After the build: the offline cache's file list and the worker's version (scripts/precache.mjs). */
const precache = (): Plugin => {
  let outDir = "dist";
  /** Each add-on's entry chunk (features/cas/addons/<id>/addon.tsx), so its files are cached only once it's installed. */
  const addons: Record<string, string> = {};
  return {
    name: "axiom-precache",
    apply: "build",
    configResolved: (c) => void (outDir = c.build.outDir),
    generateBundle(_, bundle) {
      for (const c of Object.values(bundle))
        if (c.type === "chunk") for (const id of c.moduleIds) {
          const m = ADDON_ENTRY.exec(id.replace(/\\/g, "/"));
          if (m?.[1]) addons[m[1]] = c.fileName;
        }
    },
    closeBundle: () => void finishPrecache(outDir, addons),
  };
};

/** package.json's version, shown under the screen (screen/dialogs.tsx, Legal). */
const version: string = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")).version;

export default defineConfig({
  base: "./",
  define: { __APP_VERSION__: JSON.stringify(version) },
  // warmup: the dev server transforms the app before the first request, so the first load doesn't wait on it.
  server: { headers: isolation, warmup: { clientFiles: ["./src/main.tsx"] } },
  preview: { headers: isolation },
  // The chunk graph, so scripts/precache.mjs can keep add-ons out of the core offline cache.
  // Store screenshots (features/cas/addons/<id>/screenshots) go in assets/shots/, which the offline cache skips.
  build: {
    manifest: true,
    rollupOptions: {
      output: {
        assetFileNames: (info) =>
          info.originalFileNames?.some((f) => f.includes("/screenshots/")) ? "assets/shots/[name]-[hash][extname]" : "assets/[name]-[hash][extname]",
      },
    },
  },
  worker: { format: "es" },
  // Packs' sandbox (features/cas/addons/packs/vm.ts) loads only once Packs is on; listed so the dev server
  // doesn't discover it then and reload the page mid-way through turning it on.
  optimizeDeps: { include: ["quickjs-emscripten-core", "@jitl/quickjs-wasmfile-release-sync"] },
  plugins: [react(), tailwindcss(), precache()],
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
});
