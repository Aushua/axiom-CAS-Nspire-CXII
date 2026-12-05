// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The installed packs, running: each one's commands and key combinations
 * published to the shell (extend.ts), its script in the sandbox, and every
 * `axiom` call it makes answered here, after the permission check. This is
 * the only place a pack's request meets the calculator, so what a pack can
 * do is exactly what `answer` allows.
 */
import type { AgentHost, ExtendApi } from "../api";
import { checkDialog, normalizeCombo, reservedReason, type ExtCommand, type ExtEvents, type KeyConflict } from "../../extend";
import type { Key } from "../../keys";
import { rowToLinear } from "../../math/tree";
import type { Page } from "../../state/document";
import { defaultSettings, PACK_PERMISSIONS, type PackCommand, type PackPermission } from "./manifest";
import { packKeys, packSettings, storageDelete, storageGet, storageKeys, storageSet, type Installed } from "./store";

/** What the page lends the packs (addon.tsx gives the shell's own). */
export type Shell = {
  host: () => AgentHost;
  extend: ExtendApi;
  toast: (text: string, kind: "info" | "success" | "error") => void;
  /** The whole page described in words for a pack with "read" (the assistant's describeScreen). */
  describe: () => string;
};

/** The part of sandbox.ts the runtime uses, so tests can stand in for the worker. */
export type SandboxLike = {
  load(uid: string, pack: { id: string; name: string; version: string }, source: string, file: string): Promise<void>;
  invoke(uid: string, kind: "command" | "event", name: string, payload?: unknown): Promise<void>;
  unload(uid: string): void;
  terminate(): void;
};

export type LogLine = { level: "log" | "warn" | "error"; text: string; at: number };

export type PackState = {
  status: "running" | "starting" | "error" | "stopped";
  error?: string;
  conflicts: KeyConflict[];
  log: LogLine[];
};

type Running = {
  p: Installed;
  /** pack.json's commands, then those its script registered. */
  commands: Map<string, PackCommand>;
  /** The pack's own combinations (pack.json, then keys.bind), before the student's. */
  keybinds: { keys: string; command: string }[];
  listening: Map<string, () => void>;
  state: PackState;
};

const tick = (ms = 40) => new Promise((r) => setTimeout(r, ms));

/** Keys a pack may press by name: those that carry nothing but themselves (keys.ts). */
const NAMED_KEYS = new Set(["enter", "approx", "backspace", "delete", "left", "right", "up", "down", "home", "end", "tab", "esc", "menu", "ctxmenu", "vars", "doc", "clear", "insertPage", "prevPage", "nextPage", "table", "selectAll", "undo", "redo", "selectLeft", "selectRight", "scratchpad", "switchApp"]);

/**
 * A command that would leave the engine with something the document doesn't
 * know about (a variable, a mode). cas.run works answers out, never stores.
 * shortcut: a word list, not the parser; a student's own program that stores
 * a global still could. Move to the AST if packs show they need finer.
 */
const STORES = /:=|→|=>|\b(Define|DelVar|ClearAZ|Lock|unLock|NewProb|setMode|CopyVar|Request|RequestStr|Local|Prgm|Func|SetMode|DelFold|NewFold)\b/;

export class PackRuntime {
  private running = new Map<string, Running>();
  private listeners = new Set<() => void>();

  constructor(
    private readonly shell: Shell,
    private readonly sandbox: () => SandboxLike,
  ) {}

  // ---- Running packs

  /** Starts p: publishes what pack.json adds, then runs its script, if it has one. */
  async start(p: Installed) {
    this.stop(p.uid);
    const r: Running = {
      p,
      commands: new Map(p.manifest.commands.map((c) => [c.id, c])),
      keybinds: [...p.manifest.keybinds],
      listening: new Map(),
      state: { status: p.manifest.main ? "starting" : "running", conflicts: [], log: [] },
    };
    this.running.set(p.uid, r);
    this.publish(r);
    const main = p.manifest.main;
    if (!main) return;
    const source = p.files[main];
    if (typeof source !== "string") return this.fail(r, `${main} is missing from the pack`);
    try {
      await this.sandbox().load(p.uid, { id: p.manifest.id, name: p.manifest.name, version: p.manifest.version }, source, main);
      if (this.running.get(p.uid) === r) this.set(r, { status: "running" });
    } catch (e) {
      this.fail(r, (e as Error).message);
    }
  }

  stop(uid: string) {
    const r = this.running.get(uid);
    if (!r) return;
    this.running.delete(uid);
    for (const off of r.listening.values()) off();
    this.shell.extend.clear(uid);
    if (r.p.manifest.main) this.sandbox().unload(uid);
    this.changed();
  }

  stopAll() {
    for (const uid of [...this.running.keys()]) this.stop(uid);
  }

  /** The worker stopped a pack for good (sandbox.ts): its commands go too, so a key doesn't run nothing. */
  crashed(uid: string, why: string) {
    const r = this.running.get(uid);
    if (!r) return;
    this.shell.extend.clear(uid);
    this.fail(r, `Stopped: ${why}`);
    this.shell.toast(`${r.p.manifest.name} was stopped: ${why}.`, "error");
  }

  state(uid: string): PackState | undefined {
    return this.running.get(uid)?.state;
  }

  /** Every command the pack has now, for its page (and the student's own keys). */
  commands(uid: string): PackCommand[] {
    return [...(this.running.get(uid)?.commands.values() ?? [])];
  }

  /** The combinations the pack itself asks for, per command. */
  ownKeys(uid: string): { keys: string; command: string }[] {
    return this.running.get(uid)?.keybinds ?? [];
  }

  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };

  private changed() {
    for (const l of this.listeners) l();
  }

  private set(r: Running, s: Partial<PackState>) {
    r.state = { ...r.state, ...s };
    this.changed();
  }

  private fail(r: Running, error: string) {
    this.set(r, { status: "error", error });
  }

  private log(r: Running, level: LogLine["level"], text: string) {
    r.state = { ...r.state, log: [...r.state.log.slice(-49), { level, text: text.slice(0, 2000), at: Date.now() }] };
    (level === "log" ? console.info : console[level])(`[${r.p.manifest.name}]`, text);
    this.changed();
  }

  /** Republishes the pack's commands and combinations, the student's own combinations winning. */
  publish(r: Running | string) {
    const run = typeof r === "string" ? this.running.get(r) : r;
    if (!run) return;
    const uid = run.p.uid;
    const mine = packKeys();
    const commands: ExtCommand[] = [...run.commands.values()].map((c) => ({
      id: c.id,
      label: c.label,
      ...(c.description ? { description: c.description } : {}),
      ...(c.apps ? { apps: c.apps } : {}),
      menu: c.menu !== false,
      palette: c.palette !== false,
      run: () => void this.runCommand(uid, c.id),
    }));
    const keybinds = [
      ...run.keybinds.filter((k) => !(`${uid}:${k.command}` in mine)),
      ...Object.entries(mine).flatMap(([ref, keys]) => (keys && ref.startsWith(`${uid}:`) ? [{ keys, command: ref.slice(uid.length + 1) }] : [])),
    ];
    const conflicts = this.shell.extend.set(uid, { name: run.p.manifest.name, commands, keybinds });
    this.set(run, { conflicts });
  }

  /** A command, chosen from the menu, the palette or a key: typed (insert) or run in the pack's script. */
  async runCommand(uid: string, id: string) {
    const r = this.running.get(uid);
    const c = r?.commands.get(id);
    if (!r || !c) return;
    if (c.insert !== undefined) {
      this.shell.host().pick({ kind: "insert", text: c.insert });
      return;
    }
    if (!r.p.manifest.main || r.state.status !== "running") {
      this.shell.toast(`${r.p.manifest.name} isn't running${r.state.error ? `: ${r.state.error}` : ""}.`, "error");
      return;
    }
    try {
      await this.sandbox().invoke(uid, "command", id);
    } catch (e) {
      const msg = (e as Error).message;
      this.log(r, "error", `${c.label}: ${msg}`);
      if (this.running.get(uid)?.state.status === "running") this.shell.toast(`${r.p.manifest.name}: ${msg}`, "error");
    }
  }

  // ---- The pack's requests

  private need(r: Running, p: PackPermission) {
    if (!r.p.manifest.permissions.includes(p)) throw new Error(`${r.p.manifest.name} didn't ask for the "${p}" permission (${PACK_PERMISSIONS[p].toLowerCase()}): add it to pack.json and axiom-store.json`);
  }

  private calculator(): Extract<Page, { kind: "calculator" }> {
    const s = this.shell.host().snapshot();
    const p = s.view === "doc" ? s.doc.pages[s.doc.active] : undefined;
    if (p?.kind !== "calculator") throw new Error("There's no entry line here: a Calculator page has to be showing");
    return p;
  }

  /** Answers one `axiom` call from the pack uid; throws what the pack's promise rejects with. */
  async answer(uid: string, method: string, a: unknown): Promise<unknown> {
    const r = this.running.get(uid);
    if (!r) throw new Error("This pack is switched off");
    const args = (a ?? {}) as Record<string, unknown>;
    const text = typeof args.text === "string" ? args.text : "";
    const host = this.shell.host;
    switch (method) {
      case "log":
        this.log(r, args.level === "warn" || args.level === "error" ? args.level : "log", String(args.text ?? ""));
        return;

      case "commands.register": {
        const id = String(args.id ?? "");
        if (!/^[a-z0-9][a-z0-9-]{0,47}$/.test(id)) throw new Error("A command's id is lower-case letters, digits and dashes");
        if (typeof args.label !== "string" || !args.label.trim()) throw new Error(`Command ${id} needs a label`);
        if (r.commands.size >= 64 && !r.commands.has(id)) throw new Error("A pack has 64 commands at most");
        const c: PackCommand = {
          id,
          label: args.label.slice(0, 60),
          menu: args.menu !== false,
          palette: args.palette !== false,
          ...(typeof args.description === "string" ? { description: args.description.slice(0, 300) } : {}),
          ...(Array.isArray(args.apps) ? { apps: args.apps.map(String) } : {}),
        };
        r.commands.set(id, c);
        this.publish(r);
        return;
      }
      case "commands.unregister":
        r.commands.delete(String(args.id));
        r.keybinds = r.keybinds.filter((k) => k.command !== args.id);
        this.publish(r);
        return;
      case "commands.run":
        if (!r.commands.has(String(args.id))) throw new Error(`No command "${String(args.id)}"`);
        return this.runCommand(uid, String(args.id));

      case "keys.bind": {
        const keys = String(args.keys ?? "");
        const command = String(args.command ?? "");
        const why = reservedReason(keys);
        if (why) throw new Error(why);
        if (!r.commands.has(command)) throw new Error(`No command "${command}" to bind ${keys} to`);
        const combo = normalizeCombo(keys)!;
        r.keybinds = [...r.keybinds.filter((k) => normalizeCombo(k.keys) !== combo), { keys: combo, command }];
        this.publish(r);
        const lost = r.state.conflicts.find((c) => normalizeCombo(c.keys) === combo);
        if (lost) throw new Error(lost.reason);
        return combo;
      }
      case "keys.unbind": {
        const combo = normalizeCombo(String(args.keys ?? ""));
        r.keybinds = r.keybinds.filter((k) => normalizeCombo(k.keys) !== combo);
        this.publish(r);
        return;
      }
      case "keys.press": {
        this.need(r, "keys");
        const list = Array.isArray(args.keys) ? args.keys : [];
        if (list.length > 200) throw new Error("200 keys at a time at most");
        const ks: Key[] = list.map((k): Key => {
          if (typeof k === "string" && [...k].length === 1) return { k: "char", c: k };
          if (typeof k === "string" && NAMED_KEYS.has(k)) return { k } as Key;
          if (k && typeof k === "object" && typeof (k as { text?: unknown }).text === "string") return { k: "text", text: (k as { text: string }).text };
          throw new Error(`No key called ${JSON.stringify(k)}: a single character, {text: "…"}, or one of ${[...NAMED_KEYS].join(", ")}`);
        });
        host().keys(ks);
        await tick();
        return;
      }

      case "ui.dialog": {
        const bad = checkDialog(a);
        if (bad) throw new Error(bad);
        if (host().snapshot().view !== "doc") throw new Error("A dialog needs a document open on the calculator");
        return this.shell.extend.dialog(a as Parameters<ExtendApi["dialog"]>[0]);
      }
      case "ui.toast":
        this.shell.toast(`${r.p.manifest.name}: ${text.slice(0, 300)}`, args.kind === "success" || args.kind === "error" ? args.kind : "info");
        return;

      case "entry.get":
        this.need(r, "entry");
        return rowToLinear(this.calculator().edit.row);
      case "entry.set":
        this.need(r, "entry");
        this.calculator();
        await tick();
        host().key({ k: "clear" });
        await tick();
        if (text) host().key({ k: "paste", text });
        await tick();
        return;
      case "entry.insert":
        this.need(r, "entry");
        if (host().snapshot().view !== "doc") throw new Error("Open a document first");
        host().pick({ kind: "insert", text });
        await tick();
        return;
      case "entry.evaluate": {
        this.need(r, "entry");
        const before = this.calculator().history.length;
        host().key({ k: "enter" });
        const end = Date.now() + 30_000;
        for (;;) {
          await tick(60);
          const s = host().snapshot();
          if (s.dialog?.kind === "error") return { ok: false, error: s.dialog.lines?.join(" ") ?? "Error" };
          const p = s.doc.pages[s.doc.active];
          if (!s.busy && p?.kind === "calculator" && p.history.length > before) {
            const e = p.history.at(-1)!;
            return { ok: true, input: e.inputText, output: e.outputText };
          }
          if (Date.now() > end) return { ok: false, error: "No answer (timed out)" };
        }
      }

      case "cas.run": {
        this.need(r, "cas");
        if (STORES.test(text)) throw new Error("cas.run works things out but never stores: no :=, →, Define or other command that changes the document");
        if (text.length > 4000) throw new Error("That's too long to work out (4000 characters at most)");
        return host().evaluate(text);
      }

      case "page.read":
        this.need(r, "read");
        return this.shell.describe();
      case "page.lastAnswer": {
        this.need(r, "read");
        const s = host().snapshot();
        const p = s.view === "doc" ? s.doc.pages[s.doc.active] : undefined;
        return p?.kind === "calculator" ? (p.history.at(-1)?.outputText ?? null) : null;
      }

      case "events.on": {
        const event = String(args.event) as keyof ExtEvents;
        if (event !== "evaluated" && event !== "pageChanged") throw new Error(`No event called "${event}" (evaluated, pageChanged)`);
        if (event === "evaluated") this.need(r, "read");
        if (!r.listening.has(event))
          r.listening.set(
            event,
            this.shell.extend.on(event, (payload) => {
              if (this.running.get(uid) !== r || r.state.status !== "running") return;
              this.sandbox()
                .invoke(uid, "event", event, payload)
                .catch((e: Error) => this.log(r, "error", `${event}: ${e.message}`));
            }),
          );
        return;
      }

      case "settings.get": {
        const all = { ...defaultSettings(r.p.manifest), ...packSettings(uid) };
        return args.key === null || args.key === undefined ? all : (all[String(args.key)] ?? null);
      }
      case "storage.get":
        return storageGet(uid, String(args.key));
      case "storage.set":
        return storageSet(uid, String(args.key), args.value);
      case "storage.delete":
        return storageDelete(uid, String(args.key));
      case "storage.keys":
        return storageKeys(uid);

      case "sleep":
        await tick(Math.max(0, Math.min(Number(args.ms) || 0, 60_000)));
        return;
    }
    throw new Error(`axiom has no ${method}`);
  }
}
