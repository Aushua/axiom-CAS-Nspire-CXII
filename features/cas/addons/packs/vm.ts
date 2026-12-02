// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One pack's script in QuickJS (JavaScript compiled to WebAssembly): its own
 * runtime and memory, nothing in its globals but the language and `axiom`.
 * No fetch, DOM, storage, timers or imports exist in there, so a pack can't
 * send anything anywhere or read what it isn't given; each call into it has
 * a deadline, so a loop that never ends is stopped, not the calculator.
 *
 * Every `axiom` call becomes host(method, args), a promise the host answers
 * (bridge.ts, across the worker's postMessage in sandbox-worker.ts): the
 * permission checks live on that side, never in here. This file doesn't
 * care where it runs, so it's tested in Node with the same wasm.
 */
import type { QuickJSContext, QuickJSHandle, QuickJSRuntime, QuickJSWASMModule } from "quickjs-emscripten-core";

export type HostCall = (method: string, args: unknown) => Promise<unknown>;

export type VmOptions = {
  /** How long one call into the pack may run before it's stopped. */
  timeoutMs?: number;
  memoryBytes?: number;
  /** The pack has stopped for good (a runaway loop, out of memory): why. */
  onCrash?: (why: string) => void;
};

/**
 * The `axiom` object, written in the pack's own JavaScript. __host and
 * __dispatch are the only ways across; __host is taken out of sight first.
 */
const PRELUDE = String.raw`(() => {
  "use strict";
  const host = globalThis.__host;
  delete globalThis.__host;
  const info = JSON.parse(globalThis.__pack);
  delete globalThis.__pack;
  const call = (method, args) => host(method, JSON.stringify(args === undefined ? null : args)).then((r) => (r === undefined ? undefined : JSON.parse(r)));
  const fn = (f, what) => {
    if (typeof f !== "function") throw new TypeError(what + " needs a function");
    return f;
  };
  const commands = new Map();
  const events = new Map();
  const show = (v) => {
    if (typeof v === "string") return v;
    try { return JSON.stringify(v); } catch (e) { return String(v); }
  };
  const log = (level) => (...a) => void call("log", { level, text: a.map(show).join(" ") });
  globalThis.console = Object.freeze({ log: log("log"), info: log("log"), debug: log("log"), warn: log("warn"), error: log("error") });
  const deep = (o) => { Object.values(o).forEach((v) => typeof v === "object" && v && deep(v)); return Object.freeze(o); };
  globalThis.axiom = deep({
    pack: info,
    commands: {
      register(id, f, options) {
        commands.set(String(id), fn(f, "commands.register(id, fn, options)"));
        return call("commands.register", Object.assign({}, options || {}, { id: String(id) }));
      },
      handle(id, f) {
        commands.set(String(id), fn(f, "commands.handle(id, fn)"));
      },
      unregister(id) {
        commands.delete(String(id));
        return call("commands.unregister", { id: String(id) });
      },
      run(id) {
        const f = commands.get(String(id));
        return f ? Promise.resolve().then(() => f()) : call("commands.run", { id: String(id) });
      },
    },
    keys: {
      bind: (keys, command) => call("keys.bind", { keys: String(keys), command: String(command) }),
      unbind: (keys) => call("keys.unbind", { keys: String(keys) }),
      press: (keys) => call("keys.press", { keys: Array.isArray(keys) ? keys : [keys] }),
    },
    ui: {
      dialog: (spec) => call("ui.dialog", spec),
      confirm: (text, title) => call("ui.dialog", { title: title || info.name, body: [String(text)], buttons: ["OK", "Cancel"] }).then((r) => Boolean(r && r.button === "OK")),
      choose: (title, options, label) =>
        call("ui.dialog", { title: String(title), fields: [{ type: "select", key: "choice", label: label || "", options }] }).then((r) => (r && r.button === "OK" ? r.values.choice : null)),
      prompt: (title, label, value) =>
        call("ui.dialog", { title: String(title), fields: [{ key: "text", label: String(label || ""), value: value === undefined ? "" : String(value) }] }).then((r) => (r && r.button === "OK" ? r.values.text : null)),
      toast: (text, kind) => call("ui.toast", { text: String(text), kind: kind || "info" }),
    },
    entry: {
      get: () => call("entry.get"),
      set: (text) => call("entry.set", { text: String(text) }),
      insert: (text) => call("entry.insert", { text: String(text) }),
      evaluate: () => call("entry.evaluate"),
    },
    cas: { run: (text) => call("cas.run", { text: String(text) }) },
    page: { read: () => call("page.read"), lastAnswer: () => call("page.lastAnswer") },
    on(event, f) {
      fn(f, "axiom.on(event, fn)");
      let set = events.get(event);
      if (!set) {
        set = new Set();
        events.set(event, set);
        call("events.on", { event: String(event) }).catch((e) => console.error(String(e)));
      }
      set.add(f);
      return () => set.delete(f);
    },
    settings: { get: (key) => call("settings.get", { key: key === undefined ? null : String(key) }) },
    storage: {
      get: (key) => call("storage.get", { key: String(key) }),
      set: (key, value) => call("storage.set", { key: String(key), value: value === undefined ? null : value }),
      delete: (key) => call("storage.delete", { key: String(key) }),
      keys: () => call("storage.keys"),
    },
    sleep: (ms) => call("sleep", { ms: Number(ms) || 0 }),
  });
  globalThis.__dispatch = (kind, name, json) => {
    const payload = JSON.parse(json);
    if (kind === "command") {
      const f = commands.get(name);
      if (!f) return Promise.reject(new Error('No code for the command "' + name + '": give it some with axiom.commands.handle("' + name + '", fn)'));
      return Promise.resolve().then(() => f(payload)).then(() => undefined);
    }
    return Promise.all([...(events.get(name) || [])].map((f) => Promise.resolve().then(() => f(payload)))).then(() => undefined);
  };
})();`;

export class PackVm {
  private rt: QuickJSRuntime;
  private ctx: QuickJSContext;
  private deadline = 0;
  private dead: string | null = null;
  private interrupted = false;
  private readonly timeout: number;

  constructor(
    mod: QuickJSWASMModule,
    private readonly pack: { id: string; name: string; version: string },
    private readonly host: HostCall,
    private readonly opts: VmOptions = {},
  ) {
    this.timeout = opts.timeoutMs ?? 2000;
    this.rt = mod.newRuntime();
    this.rt.setMemoryLimit(opts.memoryBytes ?? 64 * 1024 * 1024);
    this.rt.setMaxStackSize(1024 * 1024);
    // Remembered, since an interrupt inside an async function only rejects its promise.
    this.rt.setInterruptHandler(() => (this.interrupted ||= Date.now() > this.deadline));
    this.ctx = this.rt.newContext();
    const ctx = this.ctx;

    const hostFn = ctx.newFunction("__host", (mh, ah) => {
      const method = ctx.getString(mh);
      const d = ctx.newPromise();
      let args: unknown;
      try {
        args = JSON.parse(ctx.getString(ah));
      } catch {
        args = null;
      }
      void this.host(method, args).then(
        (v) => {
          if (!this.alive) return;
          if (v === undefined) d.resolve();
          else {
            const s = ctx.newString(JSON.stringify(v));
            d.resolve(s);
            s.dispose();
          }
        },
        (e: unknown) => {
          if (!this.alive) return;
          const err = ctx.newError(e instanceof Error ? e.message : String(e));
          d.reject(err);
          err.dispose();
        },
      );
      d.settled.then(() => this.pump());
      return d.handle;
    });
    ctx.setProp(ctx.global, "__host", hostFn);
    hostFn.dispose();
    const info = ctx.newString(JSON.stringify(pack));
    ctx.setProp(ctx.global, "__pack", info);
    info.dispose();
    this.run(() => ctx.evalCode(PRELUDE, "axiom-prelude.js"), "starting").dispose();
  }

  get alive() {
    return this.dead === null;
  }

  /** Runs the pack's script; an error in it is thrown, with its line. */
  start(source: string, file = "main.js") {
    this.run(() => this.ctx.evalCode(source, `${this.pack.id}/${file}`), file).dispose();
    // What the script started (an await at its top level, a registration) carries on.
    this.pump();
  }

  /** A command or an event, into the pack; settles when its code (and what it awaited) is done. */
  invoke(kind: "command" | "event", name: string, payload: unknown = null): Promise<void> {
    if (!this.alive) return Promise.reject(new Error(`${this.pack.name} has stopped: ${this.dead}`));
    const ctx = this.ctx;
    const dispatch = ctx.getProp(ctx.global, "__dispatch");
    const args = [ctx.newString(kind), ctx.newString(name), ctx.newString(JSON.stringify(payload ?? null))];
    let promise: QuickJSHandle;
    try {
      promise = this.run(() => ctx.callFunction(dispatch, ctx.undefined, ...args), name);
    } finally {
      dispatch.dispose();
      args.forEach((a) => a.dispose());
    }
    const native = ctx.resolvePromise(promise);
    promise.dispose();
    this.pump();
    return native.then((r) => {
      if (r.error) {
        const why = this.message(r.error);
        r.error.dispose();
        throw new Error(why);
      }
      r.value.dispose();
    });
  }

  /** Runs the promise jobs waiting in the pack (what its awaits resume), under the deadline. */
  private pump() {
    if (!this.alive) return;
    this.deadline = Date.now() + this.timeout;
    const r = this.rt.executePendingJobs();
    if (this.interrupted) this.crash(`it ran for more than ${this.timeout / 1000} s without stopping`);
    if (r.error) {
      const why = this.message(r.error);
      r.error.dispose();
      if (/out of memory/i.test(why)) this.crash("it ran out of memory");
      else if (this.alive) void this.host("log", { level: "error", text: why }).catch(() => {});
    }
  }

  /** f under the deadline: its value, or the pack's error thrown as a message. */
  private run(f: () => ReturnType<QuickJSContext["evalCode"]>, what: string): QuickJSHandle {
    if (!this.alive) throw new Error(`${this.pack.name} has stopped: ${this.dead}`);
    this.deadline = Date.now() + this.timeout;
    const r = f();
    if (r.error) {
      const why = this.message(r.error);
      r.error.dispose();
      if (this.interrupted) this.crash(`${what} ran for more than ${this.timeout / 1000} s without stopping`);
      else if (/out of memory/i.test(why)) this.crash(`${what} ran out of memory`);
      throw new Error(why);
    }
    return r.value;
  }

  private message(h: QuickJSHandle): string {
    const e = this.ctx.dump(h) as { name?: string; message?: string; stack?: string } | string;
    if (typeof e !== "object" || e === null) return String(e);
    const where = /\((?:[^)]*\/)?([^/)]+:\d+(?::\d+)?)\)/.exec(e.stack ?? "")?.[1];
    return `${e.name ?? "Error"}: ${e.message ?? ""}${where ? ` (${where})` : ""}`;
  }

  private crash(why: string) {
    if (!this.alive) return;
    this.dead = why;
    this.opts.onCrash?.(why);
  }

  dispose() {
    this.dead ??= "it was switched off";
    try {
      this.ctx.dispose();
      this.rt.dispose();
    } catch {
      // A crashed runtime may still hold handles; the worker's memory goes with it.
    }
  }
}
