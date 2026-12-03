import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { E2EConfig } from "e2e";
import { web } from "@e2e-dev/web";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// The model key lives in .env (never committed); copy .env.example to make one.
const env = fileURLToPath(new URL(".env", import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);

// The endpoint is the student's own: there is no default to fall back to.
const baseURL = process.env.LLM_BASE_URL;
if (!baseURL) throw new Error("e2e.config.ts: set LLM_BASE_URL in .env (copy .env.example).");

export default {
  // One worker: each test boots its own browser and compiles Giac's 19 MB wasm.
  workers: 1,
  // The app under test: Axiom's dev server, started by the runner on a free port.
  targets: [
    {
      name: "web",
      engine: web({ viewport: { width: 1440, height: 900 } }),
      app: {
        url: "http://127.0.0.1:0",
        command: {
          executable: "npm",
          args: ["run", "dev", "--", "--port", "{port}", "--strictPort", "--host", "127.0.0.1"],
          startupTimeout: 180_000,
          log: ".e2e/logs/app.log",
        },
      },
    },
  ],
  // The model behind agent.* steps: an OpenAI-compatible endpoint, its key from .env.
  agents: {
    default: {
      model: createOpenAICompatible({
        name: "e2e",
        baseURL,
        ...(process.env.LLM_API_KEY ? { apiKey: process.env.LLM_API_KEY } : {}),
      }).chatModel(process.env.LLM_MODEL ?? "gpt-6-luna"),
      system:
        "You are a careful QA agent. Verify every outcome on screen before saying a goal is done.",
      context:
        "Axiom is a TI-Nspire-style calculator in the browser. The screen is a 4:3 panel above or beside an on-screen keypad whose buttons have accessible names such as \"2\", \"plus\", \"enter\", \"menu\" (the computer keyboard works too). Keys type into the entry line; Enter evaluates. Under the screen, a live region reads \"<input>. Result: <answer>\".",
    },
  },
} satisfies E2EConfig;
