// SPDX-License-Identifier: GPL-3.0-or-later
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { newQuickJSWASMModuleFromVariant, type QuickJSWASMModule } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
// The example pack repo in docs/, run as a student would get it.
import formsJson from "../../../../docs/packs-example/packs/vce-forms/pack.json";
import formsMain from "../../../../docs/packs-example/packs/vce-forms/main.js?raw";
import { Extensions, type DialogResult, type DialogSpec } from "../../extend";
import type { AgentHost } from "../api";
import type { Key } from "../../keys";
import { chars } from "../../math/tree";
import { parsePack, type PackManifest } from "./manifest";
import { PackRuntime, type SandboxLike, type Shell } from "./runtime";
import { PackVm } from "./vm";
import type { Installed } from "./store";

// Packs' own storage is IndexedDB in the browser; a map here.
vi.mock("./store", async (orig) => {
  const m = new Map<string, unknown>();
  return {
    ...(await orig<typeof import("./store")>()),
    storageGet: async (uid: string, k: string) => m.get(`${uid}:${k}`) ?? null,
    storageSet: async (uid: string, k: string, v: unknown) => void m.set(`${uid}:${k}`, v),
    storageDelete: async (uid: string, k: string) => void m.delete(`${uid}:${k}`),
    storageKeys: async () => [],
    packKeys: () => ({}),
    packSettings: () => ({}),
  };
});

let mod: QuickJSWASMModule;
beforeAll(async () => {
  mod = await newQuickJSWASMModuleFromVariant(variant);
});

/** The worker, in-process: each pack's PackVm answered by the runtime. */
function inProcess(rt: () => PackRuntime): SandboxLike {
  const vms = new Map<string, PackVm>();
  return {
    async load(uid, pack, source, file) {
      const vm = new PackVm(mod, pack, (m, a) => rt().answer(uid, m, a), { onCrash: (why) => rt().crashed(uid, why) });
      vms.set(uid, vm);
      vm.start(source, file);
    },
    invoke: (uid, kind, name, payload) => vms.get(uid)!.invoke(kind, name, payload),
    unload: (uid) => vms.get(uid)?.dispose(),
    terminate: () => vms.forEach((v) => v.dispose()),
  };
}

/** A calculator page with an entry line and history, and an engine that knows a few answers. */
function fakeCalculator(answers: Record<string, string>) {
  const state = { entry: "", history: [] as { inputText: string; outputText: string }[], keys: [] as Key[] };
  const host = {
    snapshot: () => ({
      view: "doc",
      busy: false,
      dialog: null,
      doc: { active: 0, pages: [{ kind: "calculator", edit: { row: chars(state.entry) }, history: state.history }] },
    }),
    key: (k: Key) => {
      state.keys.push(k);
      if (k.k === "clear") state.entry = "";
      if (k.k === "paste") state.entry += k.text;
      if (k.k === "enter") {
        state.history.push({ inputText: state.entry, outputText: answers[state.entry] ?? "?" });
        state.entry = "";
      }
    },
    keys: (ks: Key[]) => ks.forEach(host.key),
    pick: vi.fn(),
    evaluate: async (text: string) => (text in answers ? { ok: true, text: answers[text]! } : { ok: false, text: "Error: Invalid input" }),
  };
  return { state, host: host as unknown as AgentHost & typeof host };
}

function installed(manifest: PackManifest, files: Record<string, string>): Installed {
  return { uid: `example/packs#${manifest.id}`, repo: "example/packs", sha: "a".repeat(40), official: false, listed: { id: manifest.id, path: "", name: manifest.name, description: "", version: manifest.version, permissions: manifest.permissions }, manifest, files, at: 0 };
}

const forms = (() => {
  const p = parsePack(formsJson, { id: "vce-forms", permissions: ["entry", "cas", "read"] });
  if (!p.ok) throw new Error(p.error);
  return p.value;
})();

describe("the packs' runtime", () => {
  let ext: Extensions;
  let dialogs: DialogSpec[];
  let answerDialog: (spec: DialogSpec) => DialogResult | null;
  let toasts: string[];
  let rt: PackRuntime;
  let calc: ReturnType<typeof fakeCalculator>;

  const start = async (answers: Record<string, string>) => {
    calc = fakeCalculator(answers);
    const shell: Shell = {
      host: () => calc.host,
      extend: {
        set: (o, c) => ext.set(o, c),
        clear: (o) => ext.clear(o),
        dialog: async (spec) => (dialogs.push(spec), answerDialog(spec)),
        on: (e, f) => ext.on(e, f),
      },
      toast: (t) => void toasts.push(t),
      describe: () => "a page",
    };
    rt = new PackRuntime(shell, () => sandbox);
    const sandbox = inProcess(() => rt);
    await rt.start(installed(forms, { "main.js": formsMain }));
  };

  beforeEach(() => {
    ext = new Extensions();
    dialogs = [];
    toasts = [];
    answerDialog = (spec) => ({ button: "OK", values: { form: (spec.fields![0] as { value: string }).value } });
  });

  it("puts Choose Form in the Calculator's Packs menu and on Alt+Enter", async () => {
    await start({});
    expect(rt.state("example/packs#vce-forms")?.status).toBe("running");
    expect(ext.menu("calculator")?.items?.[0]).toMatchObject({ label: "VCE Forms", items: [{ label: "Choose Form…" }] });
    expect(ext.menu("graphs")).toBeNull();
    expect(ext.keyed("Alt+Enter", "calculator")?.label).toBe("Choose Form…");
    expect(ext.keyed("Alt+Enter", null)).toBeUndefined();
  });

  it("offers only the forms that change the answer, worked out, and enters the one chosen", async () => {
    await start({
      "x^2+5*x+6": "x^2+5·x+6",
      "factor(x^2+5*x+6)": "(x+2)·(x+3)",
      "completeSquare(x^2+5*x+6,x)": "(x+5/2)^2-1/4",
      "expand(x^2+5*x+6)": "x^2+5·x+6",
      "propFrac(x^2+5*x+6)": "x^2+5·x+6",
      "comDenom(x^2+5*x+6)": "x^2+5·x+6",
    });
    calc.state.entry = "x^2+5*x+6";
    answerDialog = () => ({ button: "OK", values: { form: "tp" } });
    await rt.runCommand("example/packs#vce-forms", "choose");
    expect(dialogs).toHaveLength(1);
    const field = dialogs[0]!.fields![0] as { options: { label: string; value: string; preview: string }[] };
    expect(field.options.map((o) => [o.value, o.preview])).toEqual([
      ["factor", "(x+2)·(x+3)"],
      ["tp", "(x+5/2)^2-1/4"],
    ]);
    expect(dialogs[0]!.body).toEqual([{ math: "x^2+5*x+6" }]);
    expect(calc.state.history.at(-1)).toEqual({ inputText: "completeSquare(x^2+5*x+6,x)", outputText: "(x+5/2)^2-1/4" });
  });

  it("gives a proper fraction for a rational function, and starts on the last pick next time", async () => {
    const answers = {
      "(x^2+1)/(x+2)": "(x^2+1)/(x+2)",
      "propFrac((x^2+1)/(x+2))": "5/(x+2)+x-2",
      "expand((x^2+1)/(x+2))": "x^2/(x+2)+1/(x+2)",
    };
    await start(answers);
    calc.state.entry = "(x^2+1)/(x+2)";
    answerDialog = () => ({ button: "OK", values: { form: "expand" } });
    await rt.runCommand("example/packs#vce-forms", "choose");
    expect(calc.state.history.at(-1)?.inputText).toBe("expand((x^2+1)/(x+2))");
    calc.state.entry = "(x^2+1)/(x+2)";
    answerDialog = () => null;
    await rt.runCommand("example/packs#vce-forms", "choose");
    expect((dialogs[1]!.fields![0] as { value: string }).value).toBe("expand");
    expect(calc.state.history).toHaveLength(1);
  });

  it("uses the last answer when the entry line is empty, and says so when nothing's there", async () => {
    await start({});
    await rt.runCommand("example/packs#vce-forms", "choose");
    expect(toasts.at(-1)).toMatch(/Type something/);
  });

  it("refuses what a pack didn't ask for, and anything that stores", async () => {
    await start({});
    await expect(rt.answer("example/packs#vce-forms", "keys.press", { keys: ["enter"] })).rejects.toThrow(/"keys" permission/);
    await expect(rt.answer("example/packs#vce-forms", "cas.run", { text: "a:=5" })).rejects.toThrow(/never stores/);
    await expect(rt.answer("example/packs#vce-forms", "cas.run", { text: "Define f(x)=x" })).rejects.toThrow(/never stores/);
    await expect(rt.answer("example/packs#vce-forms", "ui.dialog", { title: "" })).rejects.toThrow(/title/);
    await expect(rt.answer("example/packs#vce-forms", "keys.bind", { keys: "Ctrl+S", command: "choose" })).rejects.toThrow(/Axiom/);
    await expect(rt.answer("example/packs#vce-forms", "fetch", {})).rejects.toThrow(/no fetch/);
  });

  it("lets a script add commands and keys as it runs, and takes them all away when stopped", async () => {
    await start({});
    await rt.answer("example/packs#vce-forms", "commands.register", { id: "hello", label: "Hello", palette: true, menu: false });
    expect(await rt.answer("example/packs#vce-forms", "keys.bind", { keys: "alt+h", command: "hello" })).toBe("Alt+H");
    expect(ext.keyed("Alt+H")?.label).toBe("Hello");
    expect(ext.palette("calculator").map((c) => c.label)).toEqual(["Hello"]);
    rt.stop("example/packs#vce-forms");
    expect(ext.keyed("Alt+H")).toBeUndefined();
    expect(ext.menu("calculator")).toBeNull();
  });
});
