// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Conditions kept in a variable, and those joined by and, or, xor and not
 * (each checked on a real CX II CAS).
 *
 * x=1 and y=2→w keeps the condition, and so do solve(x^2=1,x)→s and
 * [solve(x=1,x),2]→m: wherever the name is used after, the condition stands in
 * its place, worked out with what its names hold by then. Giac would work it
 * out as it's stored (x=1 is false to it) and hand back that, so it's stored
 * unevaluated, w:='(x=1) and (y=2)', and an entry that names it has the
 * condition put in before Giac sees it. A function that is a condition, or
 * that names one, is put in as it was typed in the same way.
 */
import { isCommand, mapAst, parse, type Ast } from "../math/ast";
import { print } from "../math/print";
import { chain, eachRelation, holdsCondition, isCondition, isRelation, isTruth, simplified } from "./conditions";
import { definedPair, parsedSource } from "./eval-source";
import { format, unrounded } from "./format";
import type { EvalResult } from "./evaluate";
import { decodeSource, sourceVar } from "./program";
import { giacName } from "./translate";

type Giac = (cmd: string) => Promise<string>;
type Run = (text: string) => Promise<EvalResult>;

const CONSTANTS = new Set(["i", "π", "ℯ", "true", "false", "undef", "ans", "Ans"]);
const isName = (n: string) => /^\p{L}[\p{L}\p{N}_]*$/u.test(n) && !CONSTANTS.has(n);

function names(a: Ast): Set<string> {
  const out = new Set<string>();
  mapAst(a, (x) => {
    if (x.k === "sym" && isName(x.name)) out.add(x.name);
    return x;
  });
  return out;
}

/** piecewise(2,x=1,3,x≠1) as piecewise(2,x=1,3): the last piece is what's left. */
function otherwise(a: Ast): Ast {
  if (a.k !== "call" || a.f !== "piecewise" || a.args.length !== 4) return a;
  const [, c, , d] = a.args as [Ast, Ast, Ast, Ast];
  const rest = simplified({ k: "not", a: c });
  return rest && print(rest) === print(simplified(d) ?? d) ? { ...a, args: a.args.slice(0, 3) } : a;
}

/** What each of these names keeps that is or holds a condition; row(n) is the mark of a matrix of one row. */
async function kept(of: Iterable<string>, giac: Giac, row: (name: string) => string): Promise<Map<string, Ast>> {
  const out = new Map<string, Ast>();
  const list = [...of];
  if (!list.length) return out;
  const types = (await giac(`[${list.map((n) => `type(${giacName(n)})`).join(",")}]`)).replace(/^\s*(list)?\[|\]\s*$/g, "").split(",").map((t) => t.trim());
  for (const [k, n] of list.entries()) {
    if (types[k] !== "expression" && types[k] !== "vector") continue;
    // In a list: a number on its own comes with its decimal, sqrt(2)=1.41421356237.
    const read = async () => (await giac(`[${giacName(n)}]`)).trim().replace(/^(?:list)?\[|\]$/g, "");
    let raw = await read();
    if (!/[=<>≠]/.test(raw)) continue;
    // With a decimal in it, again with every digit the handheld keeps.
    if (/\d\.\d/.test(raw)) {
      await giac("Digits:=14");
      raw = await read();
      await giac("Digits:=12");
    }
    try {
      // A stored ≠ comes back as <>.
      const value = format(raw.replace(/<>|!=/g, "≠"), { hint: "bool", digits: 14, listify: !raw.startsWith("[[") && (await giac(`${row(giacName(n))}==1`)).trim() !== "true" });
      if (holdsCondition(value) && !names(value).has(n)) out.set(n, mapAst(value, otherwise));
    } catch {
      // Not one that can be read: left to Giac.
    }
  }
  return out;
}

/** An entry with each condition kept in a variable in its name's place; own: the names that are only a variable in it (the x of solve(…,x)). */
export async function withConditions(a: Ast, giac: Giac, own: Set<string>, row: (name: string) => string): Promise<Ast> {
  const pair = definedPair(a);
  // A function's names are looked up when it's called.
  if (pair?.[0].k === "call" && pair[0].f !== "index") return a;
  const body = pair ? pair[1] : a;
  const free = names(body);
  for (const n of own) free.delete(n);
  // The student's one-line functions, as typed: one that is a condition, or names one.
  const calls = new Map<string, { params: string[]; body: Ast }>();
  const fs = new Set<string>();
  mapAst(body, (x) => {
    if (x.k === "call" && x.f !== "index" && isName(x.f) && !isCommand(x.f)) fs.add(x.f);
    return x;
  });
  for (const f of fs) {
    const s = parsedSource(decodeSource(await giac(sourceVar(f))));
    if (!s) continue;
    calls.set(f, s);
    for (const n of names(s.body)) if (!s.params.includes(n)) free.add(n);
  }
  const found = await kept(free, giac, row);
  const put = (x: Ast, given?: Map<string, Ast>) => mapAst(x, (y) => (y.k === "sym" && (given?.get(y.name) ?? (own.has(y.name) ? undefined : found.get(y.name)))) || y);
  for (const [f, s] of calls) if (!isCondition(s.body) && !mayHold(s.body, SOLVED) && ![...names(s.body)].some((n) => found.has(n) && !s.params.includes(n))) calls.delete(f);
  if (!found.size && !calls.size && !(pair ?? [a]).some((x) => holdsItem(x))) return a;
  const out = mapAst(put(body), (x) => {
    const s = x.k === "call" ? calls.get(x.f) : undefined;
    if (!s || x.k !== "call" || x.args.length !== s.params.length) return x;
    // seq(g(k),k,1,3), where g solves: Giac works it out for each k.
    if (!isCondition(s.body) && x.args.some((y) => [...names(y)].some((n) => own.has(n)))) return x;
    return put(s.body, new Map(s.params.map((p, i) => [p, x.args[i]!])));
  });
  // An item of one that holds a condition: Giac would work the whole of it out.
  const picked = mapAst(out, (x) => (x.k === "call" && x.f === "index" ? (itemOf(x) ?? x) : x));
  if (!pair) return picked;
  return a.k === "define" ? { ...a, rhs: picked } : a.k === "bin" && a.op === "→" ? { ...a, a: picked } : { ...(a as Extract<Ast, { k: "bin" }>), b: picked };
}

/** l[1] or m[1,2] of a list or matrix written out, with a condition in it: the item. */
function itemOf(a: Extract<Ast, { k: "call" }>): Ast | null {
  const [box, ...at] = a.args;
  if (!box || (box.k !== "list" && box.k !== "mat") || !mayHold(box) || !at.every((x) => x.k === "num" && /^\d+$/.test(x.v))) return null;
  const [i, j] = at.map((x) => Number((x as { v: string }).v) - 1);
  if (box.k === "list") return at.length === 1 ? (box.items[i!] ?? null) : null;
  return at.length === 2 ? (box.rows[i!]?.[j!] ?? null) : null;
}
const holdsItem = (a: Ast): boolean => {
  let found = false;
  mapAst(a, (x) => {
    if (x.k === "call" && x.f === "index" && itemOf(x)) found = true;
    return x;
  });
  return found;
};

/** Commands whose answer can be a condition. */
const SOLVED = new Set(["solve", "cSolve", "deSolve", "fMin", "fMax"]);
const ANSWERS = new Set([...SOLVED, "when", "piecewise"]);
/** Commands that rewrite what they're given. */
const REWRITES = new Set(["approx", "factor", "cFactor", "expand", "comDenom", "propFrac"]);

/** Whether what's stored could be a condition, or hold one, from how it's written; of: the commands that count. */
export function mayHold(a: Ast, of = ANSWERS): boolean {
  const within = (x: Ast) => mayHold(x, of);
  switch (a.k) {
    case "bin":
      return isRelation(a) || ["and", "or", "xor"].includes(a.op) || (a.op === "|" ? within(a.a) : within(a.a) || within(a.b));
    case "not":
      return true;
    case "neg":
    case "post":
      return within(a.a);
    case "list":
      return a.items.some(within);
    case "mat":
      return a.rows.some((r) => r.some(within));
    case "call":
      return of.has(a.f) || (REWRITES.has(a.f) && !!a.args[0] && within(a.args[0]));
    default:
      return false;
  }
}

/** Whether a function's line returns or keeps a condition, or the answer of a solve for a name of its own. */
export function lineHolds(line: string, params: string[]): boolean {
  try {
    const value = /^\s*Return\s+([\s\S]+)$/i.exec(line)?.[1];
    const from = value === undefined ? definedPair(parse(line))?.[1] : parse(value);
    if (!from || !mayHold(from, SOLVED)) return false;
    let forParam = false;
    mapAst(from, (x) => {
      if (x.k === "call" && SOLVED.has(x.f) && x.args.slice(1).some((y) => [...names(y)].some((n) => params.includes(n)))) forParam = true;
      return x;
    });
    return !forParam;
  } catch {
    return false;
  }
}

/** What a store or Define of a name keeps where that's a condition or holds one (value: at full precision), or true or false; null for any other entry. */
export async function conditionStored(a: Ast, run: Run): Promise<{ name: string; shown: Ast; value: Ast; warning?: Extract<EvalResult, { ok: true }>["warning"] } | null> {
  const [to, from] = definedPair(a) ?? [];
  if (to?.k !== "sym" || !from || !mayHold(from)) return null;
  const r = await run(print(from));
  if (!r.ok) return null;
  if (!isTruth(r.output) && (!holdsCondition(r.output) || names(r.output).has(to.name))) return null;
  return { name: to.name, shown: r.output, value: unrounded(r.output), warning: r.warning };
}

const inequality = (a: Ast) => isRelation(a) && a.op !== "=";
const conjuncts = (a: Ast): Ast[] => (a.k === "bin" && a.op === "and" ? [...conjuncts(a.a), ...conjuncts(a.b)] : [a]);
const and = (list: Ast[]): Ast => list.reduce((a, b) => ({ k: "bin", op: "and", a, b }));

/**
 * Relations joined by and, or, xor and not, each worked out on its own and
 * joined as the handheld does (conditions.ts), with what a | adds: x=1 and
 * y=2|x=1 is y=2, and x>1|x<5 is 1<x<5. null leaves the entry to the usual path.
 */
export async function conditionEntry(a: Ast, run: Run): Promise<EvalResult | null> {
  const [lhs, given] = a.k === "bin" && a.op === "|" ? [a.a, conjuncts(a.b)] : [a, []];
  const alone = isRelation(lhs) && !chain(lhs);
  if (!isCondition(lhs) && !(lhs.k === "not" || (lhs.k === "bin" && ["and", "or", "xor"].includes(lhs.op)))) return null;
  if (given.some((c) => !isRelation(c))) return null;
  // x>0 after the | joins the answer; x=1 is put in.
  const limits = given.filter(inequality);
  const values = given.filter((c) => !inequality(c));
  // x+1=2|x>0, one relation, is worked out with its limit as any entry is.
  const plain = (x: Ast) => isRelation(x) && (x.a.k === "sym" || x.b.k === "sym");
  if (alone && (!limits.length || !plain(lhs))) return null;
  const work = (conditions: Ast[]) => async (x: Ast): Promise<Ast | null> => {
    if (isTruth(x)) return x;
    const r = await run(print(conditions.length ? { k: "bin", op: "|", a: x, b: and(conditions) } : x));
    return r.ok && (isTruth(r.output) || isCondition(r.output)) ? r.output : null;
  };
  const own = await eachRelation(lhs, (x) => work(plain(x) ? values : given)(x));
  const with_ = own && limits.length ? await eachRelation(and(limits), work(values)) : null;
  const all: Ast | null = limits.length ? own && with_ && { k: "bin", op: "and", a: own, b: with_ } : own;
  const output = all && simplified(all);
  return output && { ok: true, input: a, output, outputText: print(output) };
}

