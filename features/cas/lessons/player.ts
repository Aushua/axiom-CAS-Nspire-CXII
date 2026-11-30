// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lessons' player: presses a lesson's keys on the calculator, waiting after
 * each for the calculator to finish (a page opening, the engine working an
 * entry out) rather than racing ahead of it. Keys can't be taken back, so
 * going back a step sets the lesson's start up again (a new document) and
 * replays quickly up to that step; going forward presses the rest of the
 * step quickly. The student's own work is never lost: a document with
 * unsaved changes is saved before the lesson's own opens.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import type { AgentHost } from "../addons/api";
import type { Key } from "../keys";
import { toast } from "../toast";
import { capOf, keyName, keysOf, PAGE_NAMES, STARTS, type Lesson } from "./lesson";

/** Between keys while watching: slow enough to see a menu open and an item picked. */
const PACE = 420;
/** Typing goes faster than other keys, as a person types. */
const TYPE_PACE = 110;
/** Between steps while playing on: time to read the next caption. */
const BEAT = 1600;

const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Let React render what the key did, then wait while the calculator works. */
async function settle(h: AgentHost) {
  await tick(40);
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    const s = h.snapshot();
    if (!s.busy && s.engine !== "busy" && s.engine !== "loading") return;
    await tick(60);
  }
}

async function until(test: () => boolean, ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return true;
    await tick(60);
  }
  return false;
}

/** at: how many of the step's keys are in. */
export type Pos = { step: number; at: number };

export type PlayerState = {
  lesson: Lesson;
  pos: Pos;
  playing: boolean;
  /** Setting up or skipping (fast), as opposed to showing. */
  busy: boolean;
  /** Opened from a link someone sent. */
  shared: boolean;
  /** The keycap being pressed, and the key, for the bar's pop. */
  cap: number | null;
  pressed: { n: number; name: string } | null;
  ready: boolean;
};

export const startText = (l: Lesson) => (l.start === "home" ? "Starts on Home." : l.start && PAGE_NAMES[l.start] ? `Opens a new ${PAGE_NAMES[l.start]} document.` : "");

export function usePlayer(host: (() => AgentHost) | undefined, watchKeys: ((fn: (k: Key) => void) => () => void) | undefined) {
  const [st, setSt] = useState<PlayerState | null>(null);
  const live = useRef<PlayerState | null>(null);
  live.current = st;
  /** Bumped to stop whatever is pressing keys. */
  const run = useRef(0);
  /** The lesson whose own document is open (made by prepare). */
  const made = useRef<string | null>(null);

  const patch = (p: Partial<PlayerState>) => setSt((s) => (s ? { ...s, ...p } : s));

  /** The lesson's start, set up afresh; false when it couldn't be (the student's work couldn't be saved). */
  const prepare = async (h: AgentHost, l: Lesson): Promise<boolean> => {
    if (l.start === "home") {
      await h.go("home");
      await settle(h);
      return true;
    }
    const kind = l.start as (typeof STARTS)[number] | undefined;
    if (!kind || !STARTS.includes(kind)) return true;
    const s = h.snapshot();
    const ours = made.current === l.id && s.view === "doc" && s.path === null && s.doc.title === l.title;
    if (!ours && s.dirty && !s.scratch) {
      try {
        await h.save(s.path ? undefined : s.doc.title || "Untitled");
      } catch {
        /* told below */
      }
      if (!(await until(() => !h.snapshot().dirty, 5000))) {
        toast.error("Save your document first: the lesson opens a new one.");
        return false;
      }
      toast(`Your document was saved first, as "${h.snapshot().doc.title}".`);
    }
    await h.newDoc(kind, l.title);
    made.current = l.id;
    await settle(h);
    return true;
  };

  /**
   * Presses keys from pos up to `to` (a position, or every step with a beat
   * between them when playing on). fast: no pace and no lights, for skipping.
   */
  const press = async (me: number, l: Lesson, from: Pos, to: Pos | "end", fast: boolean) => {
    const h = host!();
    let { step, at } = from;
    const stop = to === "end" ? { step: l.steps.length, at: 0 } : to;
    const before = (a: Pos, b: Pos) => a.step < b.step || (a.step === b.step && a.at < b.at);
    while (before({ step, at }, stop)) {
      const items = l.steps[step]!.items;
      const keys = keysOf(items);
      const caps = capOf(items);
      if (at >= keys.length) {
        step++;
        at = 0;
        patch({ pos: { step, at }, cap: null });
        if (!fast && to === "end" && step < l.steps.length) {
          await tick(BEAT);
          if (run.current !== me) return;
        }
        continue;
      }
      const k = keys[at]!;
      if (!fast) patch({ cap: caps[at]!, pressed: { n: Date.now(), name: keyName(k) } });
      // Typing goes in as one fold when skipping (no key lost between renders), else key by key.
      if (fast && k.k === "char") {
        let end = at;
        while (end < keys.length && caps[end] === caps[at] && keys[end]!.k === "char") end++;
        h.keys(keys.slice(at, end));
        at = end;
      } else {
        h.key(k);
        at++;
      }
      await settle(h);
      if (run.current !== me) return;
      patch({ pos: { step, at } });
      if (!fast) await tick(k.k === "char" ? TYPE_PACE : PACE);
      if (run.current !== me) return;
    }
  };

  /** Stop, then do `job` (setting up first if the lesson isn't set up, or `fresh` asks). */
  const go = async (job: (me: number, l: Lesson, pos: Pos) => Promise<void>, fresh = false) => {
    const s = live.current;
    if (!s || !host) return;
    const me = ++run.current;
    patch({ playing: false, busy: true, cap: null });
    if (fresh || !s.ready) {
      if (!(await prepare(host(), s.lesson))) return patch({ busy: false });
      if (run.current !== me) return;
      patch({ ready: true, pos: { step: 0, at: 0 } });
      await job(me, s.lesson, { step: 0, at: 0 });
    } else await job(me, s.lesson, s.pos);
    if (run.current === me) patch({ busy: false, playing: false, cap: null });
  };

  const open = useCallback((lesson: Lesson, shared = false) => {
    run.current++;
    setSt({ lesson, pos: { step: 0, at: 0 }, playing: false, busy: false, shared, cap: null, pressed: null, ready: false });
  }, []);

  const pause = useCallback(() => {
    run.current++;
    patch({ playing: false, busy: false, cap: null });
  }, []);

  const close = useCallback(() => {
    run.current++;
    setSt(null);
  }, []);

  const play = () =>
    go(async (me, l, pos) => {
      // At the end: from the start again.
      if (pos.step >= l.steps.length) {
        if (!(await prepare(host!(), l))) return;
        pos = { step: 0, at: 0 };
        patch({ pos });
      }
      patch({ playing: true, busy: false });
      await press(me, l, pos, "end", false);
      if (run.current === me) host!().focus?.();
    });

  /** To the start of step i: forward by skipping, back by setting up again and skipping. */
  const jump = (i: number) => {
    const s = live.current;
    if (!s) return;
    const target = { step: Math.max(0, Math.min(i, s.lesson.steps.length)), at: 0 };
    const back = target.step < s.pos.step || (target.step === s.pos.step && s.pos.at > 0);
    void go((me, l, pos) => press(me, l, pos, target, true), back && s.ready);
  };

  const next = () => live.current && jump(live.current.pos.step + 1);
  // Partway through a step, back goes to its start; at its start, to the one before.
  const prev = () => live.current && jump(live.current.pos.at > 0 ? live.current.pos.step : live.current.pos.step - 1);
  const restart = () => void go(async () => undefined, true);

  // A key the student presses while it's playing: they've taken over, so it waits for them.
  const playing = Boolean(st?.playing);
  useEffect(() => {
    if (!playing || !watchKeys) return;
    return watchKeys(() => pause());
  }, [playing, watchKeys, pause]);

  return { st, open, close, play: () => void play(), pause, next, prev, jump, restart };
}

export type Player = ReturnType<typeof usePlayer>;
