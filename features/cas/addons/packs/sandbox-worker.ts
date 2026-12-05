// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The packs' worker: every pack's script, each in its own QuickJS runtime
 * (vm.ts), off the page's thread, so even a pack QuickJS can't stop never
 * holds up the calculator (sandbox.ts can end the whole worker). It passes
 * each `axiom` call to the page and the page's answer back; nothing here
 * decides what a pack may do.
 */
/// <reference lib="webworker" />
import { newQuickJSWASMModuleFromVariant, newVariant } from "quickjs-emscripten-core";
import base from "@jitl/quickjs-wasmfile-release-sync";
import wasmLocation from "@jitl/quickjs-wasmfile-release-sync/wasm?url";
import { PackVm } from "./vm";
import type { FromWorker, ToWorker } from "./sandbox";

const mod = newQuickJSWASMModuleFromVariant(newVariant(base, { wasmLocation }));
const vms = new Map<string, PackVm>();
const waiting = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>();
let nextId = 0;

const send = (m: FromWorker) => postMessage(m);

self.onmessage = async (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  if (m.t === "reply") {
    const w = waiting.get(m.rid);
    waiting.delete(m.rid);
    if (m.ok) w?.resolve(m.value);
    else w?.reject(new Error(m.error));
    return;
  }
  if (m.t === "unload") {
    vms.get(m.uid)?.dispose();
    vms.delete(m.uid);
    return;
  }
  if (m.t === "load") {
    vms.get(m.uid)?.dispose();
    try {
      const vm = new PackVm(
        await mod,
        m.pack,
        (method, args) => {
          // Waiting needs no trip to the page.
          if (method === "sleep") return new Promise((r) => setTimeout(r, Math.max(0, Math.min(Number((args as { ms?: number })?.ms) || 0, 60_000))));
          const rid = nextId++;
          send({ t: "call", uid: m.uid, rid, method, args });
          return new Promise((resolve, reject) => waiting.set(rid, { resolve, reject }));
        },
        { onCrash: (why) => send({ t: "crash", uid: m.uid, why }) },
      );
      vms.set(m.uid, vm);
      vm.start(m.source, m.file);
      send({ t: "loaded", uid: m.uid });
    } catch (err) {
      send({ t: "loaded", uid: m.uid, error: (err as Error).message });
    }
    return;
  }
  if (m.t === "invoke") {
    const vm = vms.get(m.uid);
    if (!vm) return send({ t: "done", rid: m.rid, error: "That pack isn't running" });
    try {
      await vm.invoke(m.kind, m.name, m.payload);
      send({ t: "done", rid: m.rid });
    } catch (err) {
      send({ t: "done", rid: m.rid, error: (err as Error).message });
    }
  }
};
