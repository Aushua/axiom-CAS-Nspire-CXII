// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The page's side of the packs' worker (sandbox-worker.ts): loads a pack's
 * script, runs its commands and events, and answers its `axiom` calls with
 * `answer` (bridge.ts, where the permission checks are). The worker starts
 * with the first pack that has a script, and a pack that stops responding
 * altogether can be ended with the whole worker (restart).
 */
export type ToWorker =
  | { t: "load"; uid: string; pack: { id: string; name: string; version: string }; source: string; file: string }
  | { t: "invoke"; uid: string; rid: number; kind: "command" | "event"; name: string; payload: unknown }
  | { t: "reply"; rid: number; ok: true; value: unknown }
  | { t: "reply"; rid: number; ok: false; error: string }
  | { t: "unload"; uid: string };

export type FromWorker =
  | { t: "call"; uid: string; rid: number; method: string; args: unknown }
  | { t: "loaded"; uid: string; error?: string }
  | { t: "done"; rid: number; error?: string }
  | { t: "crash"; uid: string; why: string };

export class Sandbox {
  private worker: Worker | null = null;
  private loads = new Map<string, { resolve: () => void; reject: (e: Error) => void }>();
  private runs = new Map<number, { resolve: () => void; reject: (e: Error) => void }>();
  private next = 0;

  constructor(
    private readonly answer: (uid: string, method: string, args: unknown) => Promise<unknown>,
    private readonly onCrash: (uid: string, why: string) => void,
  ) {}

  private get w(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL("./sandbox-worker.ts", import.meta.url), { type: "module" });
    w.onmessage = (e: MessageEvent<FromWorker>) => this.receive(e.data);
    w.onerror = (e) => {
      console.warn("The packs' worker failed:", e.message);
      for (const l of this.loads.values()) l.reject(new Error("The packs' sandbox couldn't start in this browser."));
      this.loads.clear();
    };
    this.worker = w;
    return w;
  }

  private receive(m: FromWorker) {
    if (m.t === "loaded") {
      const l = this.loads.get(m.uid);
      this.loads.delete(m.uid);
      if (m.error) l?.reject(new Error(m.error));
      else l?.resolve();
    } else if (m.t === "done") {
      const r = this.runs.get(m.rid);
      this.runs.delete(m.rid);
      if (m.error) r?.reject(new Error(m.error));
      else r?.resolve();
    } else if (m.t === "crash") this.onCrash(m.uid, m.why);
    else if (m.t === "call") {
      const reply = (msg: ToWorker) => this.worker?.postMessage(msg);
      this.answer(m.uid, m.method, m.args).then(
        (value) => reply({ t: "reply", rid: m.rid, ok: true, value }),
        (e: unknown) => reply({ t: "reply", rid: m.rid, ok: false, error: e instanceof Error ? e.message : String(e) }),
      );
    }
  }

  /** Runs the pack's script; rejects with its error (a syntax error, say). */
  load(uid: string, pack: { id: string; name: string; version: string }, source: string, file: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.loads.set(uid, { resolve, reject });
      this.w.postMessage({ t: "load", uid, pack, source, file } satisfies ToWorker);
    });
  }

  invoke(uid: string, kind: "command" | "event", name: string, payload: unknown = null): Promise<void> {
    return new Promise((resolve, reject) => {
      const rid = this.next++;
      this.runs.set(rid, { resolve, reject });
      this.w.postMessage({ t: "invoke", uid, rid, kind, name, payload } satisfies ToWorker);
    });
  }

  unload(uid: string) {
    this.worker?.postMessage({ t: "unload", uid } satisfies ToWorker);
  }

  /** Ends every pack's script at once. */
  terminate() {
    this.worker?.terminate();
    this.worker = null;
    for (const r of this.runs.values()) r.reject(new Error("The packs' sandbox was stopped"));
    this.runs.clear();
    this.loads.clear();
  }
}
