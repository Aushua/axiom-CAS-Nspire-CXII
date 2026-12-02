// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lessons: a recorded run of calculator keys, split into captioned steps,
 * and the link that carries one to a class (#L=, packed and deflated in
 * base64url, like a share link: the lesson is inside it, nothing is
 * uploaded). Pure, so it's tested without a browser.
 *
 * A step holds items: a string is a run of typing into the page (one keycap,
 * "solve(x^2=4,x)"), anything else is one key. Recording (`record`) keeps
 * what the keys did rather than every press: a typo and its del cancel out,
 * a menu opened and closed again leaves nothing, a menu wandered through
 * before a pick becomes the pick's own keys, and the keys on Home before the
 * first page become where the lesson starts (a new Calculator document, say),
 * which the player sets up for the student.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { fromBase64Url, toBase64Url } from "../../files/share";
import { menuKey } from "../../menus/types";
import type { Key } from "../../keys";
import type { Menu } from "../../menus/types";

export type Item = string | Key;
export type Step = { caption: string; items: Item[] };
/** start: "home", or the kind of page the lesson begins on (a new document's first page when it's played). */
export type Lesson = { id: string; title: string; start?: string; steps: Step[] };

export const LINK = "#L=";
/** Pages a lesson can start on: the ones a new document can open with. */
export const STARTS = ["calculator", "graphs", "geometry", "lists", "datastats", "notes", "python"] as const;
export const PAGE_NAMES: Record<string, string> = {
  calculator: "Calculator",
  graphs: "Graphs",
  geometry: "Geometry",
  lists: "Lists & Spreadsheet",
  datastats: "Data & Statistics",
  notes: "Notes",
  python: "Python",
  program: "Program Editor",
};
/** A link holds a lesson this big at most; anything larger in one is refused as damaged or hostile. */
const MAX_STEPS = 200;
const MAX_KEYS = 5000;

// ---- Keys and keycaps

/** One character typed: these run together into a string item. */
const typed = (k: Key): k is { k: "char"; c: string } => k.k === "char" && Array.from(k.c).length === 1;

export const keysOf = (items: Item[]): Key[] => items.flatMap((it) => (typeof it === "string" ? Array.from(it, (c): Key => ({ k: "char", c })) : [it]));

/** For each key of keysOf(items), the item (keycap) it belongs to, so playback lights it up. */
export const capOf = (items: Item[]): number[] => items.flatMap((it, i) => (typeof it === "string" ? Array.from(it, () => i) : [i]));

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
  selectLeft: "shift ◀",
  selectRight: "shift ▶",
  selectUp: "shift ▲",
  selectDown: "shift ▼",
  switchApp: "ctrl tab",
};

export function keyName(k: Key): string {
  if (k.k === "char") return k.c;
  if (k.k === "text") return k.text;
  if (k.k === "paste") return "paste";
  if (k.k === "template") return `${k.id} template`;
  return NAMES[k.k] ?? k.k;
}
export const capName = (it: Item) => (typeof it === "string" ? it : keyName(it));

/** What a step does, in words, for a caption the teacher hasn't written. picks: the menu choices in it. */
export function describe(items: Item[], picks: Pick[] = []): string {
  const parts: string[] = [];
  let press: string[] = [];
  const flush = () => {
    if (press.length) parts.push(`press ${press.join(" ")}`);
    press = [];
  };
  for (let i = 0; i < items.length; i++) {
    const pick = picks.find((p) => p.at === i);
    const it = items[i]!;
    if (pick) {
      flush();
      parts.push(`choose ${pick.label}`);
      i += pick.n - 1;
    } else if (typeof it === "string" || it.k === "text") {
      flush();
      parts.push(`type ${capName(it)}`);
    } else press.push(keyName(it));
  }
  flush();
  const s = parts.join(", then ");
  return s && s[0]!.toUpperCase() + s.slice(1);
}

// ---- Recording

/** Where a key was pressed, read from the calculator just before it took the key. */
export type Where = {
  /** Home, My Documents or the new-document list: not on a page. */
  nav: boolean;
  menu: boolean;
  dialog: boolean;
  /** The page's kind and a name for it that stays the same while it's the active page. */
  kind?: string;
  page?: string;
};

/** A menu choice in a step: its keys are items at..at+n-1. */
export type Pick = { at: number; n: number; label: string };

export type Rec = {
  lesson: Lesson;
  /** Per step: its menu choices, and whether the teacher wrote its caption (else it's describe()'s). */
  picks: Pick[][];
  written: boolean[];
  /** A key has reached a page; until then keys on Home only find the lesson's start. */
  started: boolean;
  /** The page the last key went to ("nav" off a page). */
  loc: string | null;
  /** The next key starts a step (after enter worked something out). */
  split: boolean;
  /** The item in the last step that opened the menu now open, while it's open. */
  menuFrom: number | null;
};

/** Keys that open a menu: what's pressed in it until a pick is tidied into the pick's own keys. */
const OPENERS = new Set<Key["k"]>(["menu", "ctxmenu", "doc", "insertPage"]);
/** Pages where enter works an entry out: each one ends a step. */
const ENTRY_PAGES = new Set(["calculator", "graphs"]);

export function startRec(id: string, at: Where): Rec {
  return {
    lesson: { id, title: "", start: at.nav ? "home" : at.kind, steps: [{ caption: "", items: [] }] },
    picks: [[]],
    written: [false],
    started: !at.nav,
    loc: at.nav ? "nav" : (at.page ?? null),
    split: false,
    menuFrom: null,
  };
}

/** The last step changed: its caption follows unless the teacher wrote one. */
function withLast(r: Rec, items: Item[], picks?: Pick[]): Rec {
  const i = r.lesson.steps.length - 1;
  const ps = picks ?? r.picks[i]!;
  const step = { caption: r.written[i] ? r.lesson.steps[i]!.caption : describe(items, ps), items };
  return { ...r, lesson: { ...r.lesson, steps: [...r.lesson.steps.slice(0, -1), step] }, picks: [...r.picks.slice(0, -1), ps] };
}

/** A new step after the last, unless the last is still empty. */
export function newStep(r: Rec): Rec {
  if (!r.lesson.steps.at(-1)?.items.length) return { ...r, split: false };
  return { ...r, split: false, menuFrom: null, lesson: { ...r.lesson, steps: [...r.lesson.steps, { caption: "", items: [] }] }, picks: [...r.picks, []], written: [...r.written, false] };
}

/** The teacher's own words for step i. */
export const writeCaption = (r: Rec, i: number, caption: string): Rec => ({
  ...r,
  lesson: { ...r.lesson, steps: r.lesson.steps.map((s, j) => (j === i ? { ...s, caption } : s)) },
  written: r.written.map((w, j) => w || j === i),
});

/** A key pressed on the calculator while recording. */
export function record(r: Rec, k: Key, at: Where): Rec {
  const loc = at.nav ? "nav" : (at.page ?? null);
  if (!r.started) {
    // Getting to the first page from Home is the lesson's start, not its keys.
    if (at.nav) return r;
    r = { ...r, started: true, loc, lesson: { ...r.lesson, start: at.kind } };
  }
  if (r.split || (loc !== r.loc && r.lesson.steps.at(-1)!.items.length)) r = newStep(r);
  r = { ...r, loc };
  const items = r.lesson.steps.at(-1)!.items;
  const last = items.at(-1);
  const typing = !at.nav && !at.menu;

  if (typing && typed(k)) return withLast(r, typeof last === "string" ? [...items.slice(0, -1), last + k.c] : [...items, k.c]);
  // del straight after typing takes the typing back, so the lesson never shows the mistake.
  if (typing && k.k === "backspace" && typeof last === "string") {
    const rest = Array.from(last).slice(0, -1).join("");
    return withLast(r, rest ? [...items.slice(0, -1), rest] : items.slice(0, -1));
  }
  const next = withLast(r, [...items, k]);
  if (!at.menu && OPENERS.has(k.k)) return { ...next, menuFrom: items.length };
  if (!at.menu && !at.dialog && (k.k === "enter" || k.k === "approx") && ENTRY_PAGES.has(at.kind ?? "")) return { ...next, split: true };
  return next;
}

/**
 * The menu picked path (an action): what was pressed in it since it opened
 * becomes the pick's own keys (each level's 1–9, A–Z), with its name for
 * the caption.
 */
export function menuPicked(r: Rec, menu: Menu, path: number[]): Rec {
  if (r.menuFrom === null) return r;
  const items = r.lesson.steps.at(-1)!.items;
  const labels: string[] = [];
  let level: Menu = menu;
  for (const i of path) {
    const item = level[i];
    if (!item) return { ...r, menuFrom: null };
    labels.push(item.label);
    level = item.items ?? [];
  }
  const at = r.menuFrom;
  const keys = path.map((i): Key => ({ k: "char", c: menuKey(i) }));
  const i = r.lesson.steps.length - 1;
  const picks = [...r.picks[i]!.filter((p) => p.at < at), { at, n: 1 + keys.length, label: labels.join(" ▸ ") }];
  return { ...withLast(r, [...items.slice(0, at + 1), ...keys], picks), menuFrom: null };
}

/** The menu closed. Without a pick, opening it did nothing, so it leaves nothing. */
export function menuClosed(r: Rec): Rec {
  if (r.menuFrom === null) return r;
  const i = r.lesson.steps.length - 1;
  const at = r.menuFrom;
  return { ...withLast(r, r.lesson.steps.at(-1)!.items.slice(0, at), r.picks[i]!.filter((p) => p.at < at)), menuFrom: null };
}

/** Without empty steps, as it's kept and sent. */
export const tidy = (l: Lesson): Lesson => ({ ...l, title: l.title.trim() || "Untitled lesson", steps: l.steps.filter((s) => s.items.length) });

/** A lesson kept before steps held items (they held keys): read the same way. */
export const migrate = (l: Lesson): Lesson => ({ ...l, steps: l.steps.map((s) => ({ caption: s.caption, items: s.items ?? (s as { keys?: Key[] }).keys ?? [] })) });

// ---- The link

/**
 * Keys without anything else to say, as one number each in a link. FROZEN:
 * links already sent read them by position, so new ones only go on the end.
 */
const NAMED: Key["k"][] = ["enter", "approx", "backspace", "delete", "left", "right", "up", "down", "home", "end", "tab", "esc", "menu", "ctxmenu", "vars", "doc", "clear", "insertPage", "prevPage", "nextPage", "table", "copy", "cut", "selectAll", "undo", "redo", "selectLeft", "selectRight", "homeScreen", "scratchpad", "save", "switchApp"];

/**
 * Deflate's preset dictionary: what lesson links keep saying, so it costs a
 * few bytes rather than its length. FROZEN: changing it breaks every link
 * sent; a better one needs a new prefix.
 */
const DICTIONARY = strToU8(
  '"Untitled lesson","graphs","geometry","notes","lists","datastats","python",{"t":"frac"},{"t":"sqrt"},{"t":"exp"},' +
    '"Choose Statistics ▸ Stat Calculations ▸ ","Choose Probability ▸ Distributions ▸ ","Choose Analyze Graph ▸ ","Choose Graph Entry/Edit ▸ Function",' +
    '"Choose Number ▸ ","Choose Calculus ▸ Integral","Choose Calculus ▸ Derivative","Choose Actions ▸ Define","Choose Algebra ▸ Factor","Choose Algebra ▸ Expand",' +
    '"home",0,[["Press ",["1"],["2"],["3"],1,0],["Type f(x):=","Type ",", then press ◀ ▶ ▲ ▼",", then type ","x^2",",x)",0],' +
    '["Choose Algebra ▸ Solve, then type ",12,["3"],["1"],"x^2=4,x)",0],["Type solve(x^2=4,x)", then press enter","solve(",0]]',
);

const enc = (it: Item): unknown => {
  if (typeof it === "string") return it;
  if (it.k === "char") return [it.c];
  if (it.k === "template") return { t: it.id };
  if (it.k === "text") return { x: it.text };
  if (it.k === "paste") return { p: it.text };
  const n = NAMED.indexOf(it.k);
  return n >= 0 ? n : { k: it.k };
};

/** An item from a link, or null when it isn't one. */
function dec(v: unknown): Item | null {
  if (typeof v === "string") return v.length <= 2000 ? v : null;
  if (typeof v === "number") return Number.isInteger(v) && NAMED[v] ? ({ k: NAMED[v] } as Key) : null;
  if (Array.isArray(v)) return v.length === 1 && typeof v[0] === "string" && v[0].length <= 4 ? { k: "char", c: v[0] } : null;
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.t === "string" && o.t.length <= 40) return { k: "template", id: o.t } as Key;
  if (typeof o.x === "string" && o.x.length <= 2000) return { k: "text", text: o.x };
  if (typeof o.p === "string" && o.p.length <= 2000) return { k: "paste", text: o.p };
  if (typeof o.k === "string" && /^[a-zA-Z]{1,20}$/.test(o.k)) return { k: o.k } as Key;
  return null;
}

/** [title, start or 0, [caption, ...items], …]: no names, no id (the link's own hash is its id). */
export function lessonLink(l: Lesson): string {
  const t = tidy(l);
  const packed = [t.title, t.start ?? 0, ...t.steps.map((s) => [s.caption, ...s.items.map(enc)])];
  return LINK + toBase64Url(deflateSync(strToU8(JSON.stringify(packed)), { level: 9, dictionary: DICTIONARY }));
}

/** A short, steady name for a link, so opening it twice keeps one copy. */
const hashOf = (s: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
};

/** The lesson in a link, or null if it's damaged (or cut short when it was sent). */
export function readLessonLink(hash: string): Lesson | null {
  if (!hash.startsWith(LINK)) return null;
  try {
    const body = hash.slice(LINK.length);
    const v = JSON.parse(strFromU8(inflateSync(fromBase64Url(decodeURIComponent(body)), { dictionary: DICTIONARY }))) as unknown;
    if (!Array.isArray(v) || typeof v[0] !== "string" || v.length - 2 > MAX_STEPS) return null;
    const start = v[1] === 0 ? undefined : v[1];
    if (start !== undefined && start !== "home" && !(STARTS as readonly unknown[]).includes(start)) return null;
    let total = 0;
    const steps: Step[] = [];
    for (const s of v.slice(2) as unknown[]) {
      if (!Array.isArray(s) || typeof s[0] !== "string") return null;
      const items = s.slice(1).map(dec);
      if (!items.length || items.some((it) => it === null)) return null;
      total += keysOf(items as Item[]).length;
      steps.push({ caption: s[0].slice(0, 1000), items: items as Item[] });
    }
    if (!steps.length || total > MAX_KEYS) return null;
    return { id: `link-${hashOf(body)}`, title: v[0].slice(0, 200) || "Untitled lesson", ...(start ? { start: start as string } : {}), steps };
  } catch {
    return null;
  }
}
