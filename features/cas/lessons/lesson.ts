// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lessons: a recorded run of calculator keys, split into captioned steps,
 * and the link that carries one to a class (#lesson=, deflated JSON in
 * base64url, like a share link: the lesson is inside it, nothing is
 * uploaded). Pure, so it's tested without a browser.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { fromBase64Url, toBase64Url } from "../files/share";
import type { Key } from "../keys";

export type Step = { caption: string; keys: Key[] };
/** start: the kind of page it was recorded on, so a student can be told where to begin. */
export type Lesson = { id: string; title: string; start?: string; steps: Step[] };

export const LINK = "#lesson=";
/** A link holds a lesson this big at most; anything larger in one is refused as damaged or hostile. */
const MAX_STEPS = 200;
const MAX_KEYS = 5000;

/** A key typed onto the end of the lesson's last step (a first step if it has none). */
export function addKey(l: Lesson, k: Key): Lesson {
  const steps = l.steps.length ? l.steps : [{ caption: "", keys: [] }];
  const last = steps.at(-1)!;
  return { ...l, steps: [...steps.slice(0, -1), { ...last, keys: [...last.keys, k] }] };
}

/** A new, empty step after the last, unless the last is still empty. */
export function newStep(l: Lesson): Lesson {
  const last = l.steps.at(-1);
  return last && !last.keys.length ? l : { ...l, steps: [...l.steps, { caption: "", keys: [] }] };
}

/** Without empty steps, as it's kept and sent. */
export const tidy = (l: Lesson): Lesson => ({ ...l, title: l.title.trim() || "Untitled lesson", steps: l.steps.filter((s) => s.keys.length) });

const NAMES: Partial<Record<Key["k"], string>> = {
  enter: "enter",
  approx: "ctrl enter",
  backspace: "del",
  delete: "delete",
  left: "◀",
  right: "▶",
  up: "▲",
  down: "▼",
  ctxmenu: "ctrl menu",
  insertPage: "ctrl I",
  prevPage: "ctrl ◀",
  nextPage: "ctrl ▶",
  homeScreen: "home",
  selectAll: "ctrl A",
};

/** How a key is shown as a keycap; typing (letters, digits, symbols) runs together into one. */
export function chips(keys: Key[]): string[] {
  const out: string[] = [];
  let typed = "";
  const flush = () => {
    if (typed) out.push(typed);
    typed = "";
  };
  for (const k of keys) {
    if (k.k === "char" || k.k === "text") typed += k.k === "char" ? k.c : k.text;
    else {
      flush();
      out.push(k.k === "template" ? `${k.id} template` : k.k === "paste" ? "paste" : (NAMES[k.k] ?? k.k));
    }
  }
  flush();
  return out;
}

/** For each key, the keycap (chips) it's part of: Show me lights it up as the key goes in. */
export function chipOf(keys: Key[]): number[] {
  let i = -1;
  let typing = false;
  return keys.map((k) => {
    const typed = k.k === "char" || k.k === "text";
    if (!(typed && typing)) i++;
    typing = typed;
    return i;
  });
}

export function lessonLink(l: Lesson): string {
  return LINK + toBase64Url(deflateSync(strToU8(JSON.stringify(tidy(l))), { level: 9 }));
}

const isKey = (k: unknown): k is Key => {
  if (!k || typeof k !== "object" || typeof (k as { k?: unknown }).k !== "string") return false;
  const { k: kind, c, text, id } = k as { k: string; c?: unknown; text?: unknown; id?: unknown };
  if (kind === "char") return typeof c === "string" && c.length <= 4;
  if (kind === "text" || kind === "paste") return typeof text === "string" && text.length <= 2000;
  if (kind === "template") return typeof id === "string";
  return /^[a-zA-Z]+$/.test(kind);
};

/** The lesson in a link, or null if it's damaged (or cut short when it was sent). */
export function readLessonLink(hash: string): Lesson | null {
  if (!hash.startsWith(LINK)) return null;
  try {
    const v = JSON.parse(strFromU8(inflateSync(fromBase64Url(hash.slice(LINK.length))))) as Partial<Lesson>;
    if (typeof v.id !== "string" || typeof v.title !== "string" || !Array.isArray(v.steps) || v.steps.length > MAX_STEPS) return null;
    let total = 0;
    for (const s of v.steps) {
      if (!s || typeof s.caption !== "string" || !Array.isArray(s.keys) || !s.keys.every(isKey)) return null;
      total += s.keys.length;
    }
    if (total > MAX_KEYS) return null;
    return { id: v.id, title: v.title.slice(0, 200), start: typeof v.start === "string" ? v.start : undefined, steps: v.steps.map((s) => ({ caption: s.caption.slice(0, 1000), keys: s.keys })) };
  } catch {
    return null;
  }
}
