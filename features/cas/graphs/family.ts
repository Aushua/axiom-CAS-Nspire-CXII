// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A function giving a list ({1,2,3}·x) is a family: a graph for each element,
 * f1_1, f1_2, f1_3, each traced, analysed and marked on its own, as on the
 * handheld (checked on a real CX II CAS). A graph's number is its function's,
 * and for a family's a thousandth more for each place along it: f1_2 is 1.002.
 */
import type { GraphsPage } from "../state/document";

/** The number of a family's graph i (from 0). */
export const memberFn = (n: number, i: number) => Number((n + (i + 1) / 1000).toFixed(3));
/** The function a graph is of: f1's for f1_2. */
export const ownerFn = (fn: number) => Math.floor(fn);
/** Which of its family's graphs it is (from 0), or −1 for a function's only one. */
export const memberIndex = (fn: number) => Math.round((fn % 1) * 1000) - 1;
/** A graph's name: f1, or f1_2 in a family. */
export const graphName = (fn: number) => `f${ownerFn(fn)}${memberIndex(fn) < 0 ? "" : `_${memberIndex(fn) + 1}`}`;

/** The numbers of some functions' graphs. A list kept in a variable (a·x) isn't seen in the text, so that function has one number. */
export const graphsIn = (functions: GraphsPage["functions"]): number[] => functions.flatMap((f) => familyMembers(f.text)?.map((_, i) => memberFn(f.n, i)) ?? [f.n]);
/** A page's, the hidden ones left out. */
export const graphsOf = (p: Pick<GraphsPage, "functions">) => graphsIn(p.functions.filter((f) => !f.hidden && f.text.trim() !== ""));

/** What a graph draws: its function's text, or its own element of a family's. */
export function graphText(functions: GraphsPage["functions"], fn: number): string | undefined {
  const text = functions.find((f) => f.n === ownerFn(fn))?.text;
  const i = memberIndex(fn);
  return text === undefined || i < 0 ? text : familyMembers(text)?.[i];
}

/** Functions that take a list whole and give a number: one inside doesn't make a family. */
const WHOLE_LIST = new Set(["sum", "product", "max", "min", "mean", "median", "dim", "count", "countif", "sumif", "stdevpop", "stdevsamp", "varpop", "varsamp", "norm", "dotp", "polyeval"]);

/**
 * The lists written out in an expression ({1,2,3}), outside strings and not
 * inside another list, nor one a function takes whole (max({1,x})) or gives an
 * element of ({1,2,3}[2]): where each starts and ends, and its elements.
 */
function listLiterals(s: string): { start: number; end: number; items: string[] }[] {
  const out: { start: number; end: number; items: string[] }[] = [];
  const calls: string[] = [];
  let quoted = false;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '"') quoted = !quoted;
    if (!quoted && s[i] === "(") calls.push(/[\p{L}\d_]*$/u.exec(s.slice(0, i))![0].toLowerCase());
    if (!quoted && s[i] === ")") calls.pop();
    if (quoted || s[i] !== "{") continue;
    const items: string[] = [];
    let depth = 0;
    let from = i + 1;
    let j = i;
    for (; j < s.length; j++) {
      const c = s[j]!;
      if ("([{".includes(c)) depth++;
      else if (")]}".includes(c)) depth--;
      if (depth === 1 && c === ",") {
        items.push(s.slice(from, j).trim());
        from = j + 1;
      }
      if (depth === 0) break;
    }
    if (j >= s.length) break;
    items.push(s.slice(from, j).trim());
    if (s[j + 1] !== "[" && !calls.some((c) => WHOLE_LIST.has(c))) out.push({ start: i, end: j + 1, items });
    i = j;
  }
  return out;
}

/**
 * A function giving a list, one expression per element (a*x+{1,2,3} is
 * a*x+1, a*x+2, a*x+3; two lists go element by element), or null when it
 * holds no list written out. A list kept in a variable isn't seen here.
 */
export function familyMembers(text: string): string[] | null {
  const lists = listLiterals(text).filter((l) => l.items.length && l.items.every(Boolean));
  if (!lists.length) return null;
  const n = Math.min(...lists.map((l) => l.items.length));
  return Array.from({ length: n }, (_, k) => {
    let out = "";
    let at = 0;
    for (const l of lists) {
      const item = l.items[k]!;
      out += text.slice(at, l.start) + (/^[\w.]+$/u.test(item) ? item : `(${item})`);
      at = l.end;
    }
    return out + text.slice(at);
  });
}
