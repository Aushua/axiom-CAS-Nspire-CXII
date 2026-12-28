// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The parts of an entry worked out before the whole goes to Giac, each as the
 * handheld does (checked on a real CX II CAS):
 * - expr("[1,2;3,4]") reads its string as if it had been typed, and
 *   string(√(2)) writes its answer as it's shown. Giac's own would read and
 *   write Giac's syntax ({1,2} was an error, √(2) came back as sqrt(2)).
 * - nCr, gcd, normPdf … of a list or matrix, one element at a time.
 * - {1,2}≤{1,3} element by element, and {1,2}<3 false.
 * - What a matrix or list can hold: 1=1 in one is true, and another list or
 *   matrix in one is an error. [solve(x=1,x),2] is [x=1,2].
 * - x|w, where w holds x=1.
 */
import { isCommand, mapAst, num, parse, sym, type Ast } from "../math/ast";
import { print } from "../math/print";
import { chain, isCondition, isRelation } from "./conditions";
import { mayHold } from "./eval-conditions";
import type { EvalResult } from "./evaluate";
import { listy, RENAME_IN, type Ctx } from "./translate";

type Run = (text: string) => Promise<EvalResult>;
type Call = Extract<Ast, { k: "call" }>;
/** Which names in the entry hold lists and matrices (containerVars). */
type Held = Pick<Ctx, "lists" | "matrices" | "rows">;

const SIZES = "Error: Sizes do not match";
const KIND = "Error: Wrong kind of input";
const COUNT = "Error: Argument error";

/** Thrown to stop the entry with its message. */
export class PartError extends Error {}

const has = (a: Ast, test: (x: Ast) => boolean): boolean => {
  let found = false;
  mapAst(a, (x) => {
    if (test(x)) found = true;
    return x;
  });
  return found;
};

/** Commands whose second argument is a variable of their own: a call in seq(string(k),k,1,3) can't be worked out before k has a value. */
const BINDS = new Set("Σ sumSeq Π seq seqGen limit lim ∫ integral d derivative nInt nDerivative solve cSolve nSolve zeros cZeros fMin fMax nfMin nfMax taylor series arcLen countIf sumIf".split(" "));

/** Commands that work out only the arguments they need: a call in one is bound as WAITS too. */
const LAZY = new Set(["when", "piecewise"]);
export const WAITS = "*";

/** Every call of the entry, inner ones first, worked out by `f`, which is told the names bound around it. */
export async function eachCall(a: Ast, f: (c: Call, bound: Set<string>) => Promise<Ast>, bound = new Set<string>()): Promise<Ast> {
  const go = (x: Ast) => eachCall(x, f, bound);
  switch (a.k) {
    case "bin": {
      // …|x=2 gives x its value after.
      const names = a.op === "|" ? new Set([...bound, ...namesIn(a.b)]) : bound;
      return { ...a, a: await eachCall(a.a, f, names), b: await go(a.b) };
    }
    case "define":
      return { ...a, rhs: await go(a.rhs) };
    case "neg":
    case "not":
    case "post":
      return { ...a, a: await go(a.a) };
    case "list":
      return { ...a, items: await Promise.all(a.items.map(go)) };
    case "mat":
      return { ...a, rows: await Promise.all(a.rows.map((r) => Promise.all(r.map(go)))) };
    case "call": {
      const own = BINDS.has(a.f) ? new Set([...bound, ...a.args.slice(1).flatMap(namesIn), "?"]) : LAZY.has(a.f) ? new Set([...bound, WAITS]) : bound;
      const args: Ast[] = [];
      for (const x of a.args) args.push(await eachCall(x, f, own));
      return f({ ...a, args }, bound);
    }
    default:
      return a;
  }
}

export function namesIn(a: Ast): string[] {
  const names: string[] = [];
  mapAst(a, (x) => {
    if (x.k === "sym") names.push(x.name);
    return x;
  });
  return names;
}

const stores = (a: Ast) => has(a, (x) => x.k === "define" || (x.k === "bin" && (x.op === "→" || x.op === ":=" || x.op === ":")));

/** An answer as string() writes it: a row is a matrix of one row, [[1,2,3]]. */
function written(a: Ast): string {
  if (a.k === "mat" && a.rows.length === 1) return `[${print(a)}]`;
  return print(a);
}

/** Commands that count a string's characters, or give one's number. */
const LETTERS = new Set(["dim", "ord", "mid", "left", "right", "inString"]);

/** One of LETTERS on a string with a character past ASCII ("cm²"), which Giac would count as several; null leaves it to Giac. */
function lettersOf(c: Call, text: string): Ast | null {
  const s = [...text];
  if (s.every((ch) => ch < "\u0080")) return null;
  const n = c.args.slice(1).map((x) => (x.k === "num" && /^\d+$/.test(x.v) ? Number(x.v) : x.k === "str" ? x.v : null));
  if (n.includes(null)) return null;
  const [p, q] = n;
  if (c.f === "dim" && !n.length) return num(s.length);
  if (c.f === "ord" && !n.length) return num(s[0]!.codePointAt(0)!);
  if (c.f === "inString" && typeof p === "string") {
    const at = text.indexOf(p, s.slice(0, Number(q ?? 1) - 1).join("").length);
    return num(at < 0 ? 0 : [...text.slice(0, at)].length + 1);
  }
  if (typeof p !== "number") return null;
  if (c.f === "left") return { k: "str", v: s.slice(0, p).join("") };
  if (c.f === "right") return { k: "str", v: p ? s.slice(-p).join("") : "" };
  return c.f === "mid" && p > 0 ? { k: "str", v: s.slice(p - 1, typeof q === "number" ? p - 1 + q : undefined).join("") } : null;
}

/** A one-line function's parameters and what was typed for it, from its name; null for any other name. */
type Lookup = (name: string) => Promise<{ params: string[]; body: Ast } | null>;

/** A call of the student's own, whose function may have an expr( in it: h("x^2",3) of Define h(s,x)=expr(s). */
const ownCall = (x: Ast): boolean => x.k === "call" && !isCommand(x.f) && x.f !== "index";

/**
 * The entry with each expr( and string( worked out: expr's string read as
 * maths, in its place, and string's answer as text. One that needs a name with
 * no value yet (seq(string(k),k,1,3)) is left to Giac. The text alone, for an
 * entry that is one expr( (a Define or LU in it runs as if typed). `show` gives
 * an answer as the Document Settings show it, for string().
 */
export async function textCalls(a: Ast, run: Run, show: Run, own: Lookup): Promise<Ast | { typed: string }> {
  if (defines(a) || !has(a, (x) => x.k === "call" && (x.f === "expr" || x.f === "string" || LETTERS.has(x.f) || ownCall(x)))) return a;
  let typed: string | undefined;
  const out = await eachCall(a, async (c, bound) => {
    const [x] = c.args;
    if (c.f === "string" && c.args.length !== 1) throw new PartError(COUNT);
    if (ownCall(c)) {
      const f = await own(c.f);
      if (!f || f.params.length !== c.args.length || !has(f.body, (y) => y.k === "call" && y.f === "expr")) return c;
      // The string first, then the parameters in what it says: x in "x^2" is the function's x.
      const put = (y: Ast) => mapAst(y, (z) => (z.k === "sym" && f.params.includes(z.name) ? c.args[f.params.indexOf(z.name)]! : z));
      const read = await textCalls(mapAst(f.body, (y) => (y.k === "call" && y.f === "expr" ? put(y) : y)), run, show, own);
      return put("typed" in read ? parse(read.typed) : read);
    }
    if (LETTERS.has(c.f) && x && (x.k === "str" || (x.k === "sym" && !bound.has(x.name)))) {
      const r = x.k === "str" ? null : await run(print(x));
      const s = r?.ok ? r.output : x;
      return (s.k === "str" && lettersOf(c, s.v)) || c;
    }
    if ((c.f !== "expr" && c.f !== "string") || c.args.length !== 1 || !x || stores(x) || namesIn(x).some((n) => bound.has(n))) return c;
    const r = x.k === "str" ? null : await (c.f === "string" ? show : run)(print(x));
    if (r && !r.ok) throw new PartError(r.error);
    const value = r?.ok ? r.output : x;
    if (c.f === "string") return { k: "str", v: written(value) };
    if (value.k !== "str") throw new PartError(KIND);
    typed = value.v;
    if (a.k === "call" && a.f === "expr") return c;
    return parse(value.v);
  });
  return a.k === "call" && a.f === "expr" && typed !== undefined ? { typed } : out;
}

/** Commands whose answer is x=… : what a list or matrix can hold, and right( and left( take a side of. */
const ANSWERS = new Set(["solve", "cSolve", "fMin", "fMax"]);
const answers = (a: Ast): boolean => (a.k === "bin" && a.op === "|" ? answers(a.a) : a.k === "call" && ANSWERS.has(a.f));

/**
 * Each solve(…) or condition written as an entry of a list or matrix as its own
 * answer, with what a | after the whole gives it; and right(solve(x=1,x)), 1.
 * Giac would put in the values alone, and take x=1 and y=2 as false.
 */
export async function answerCells(a: Ast, run: Run): Promise<{ whole: Ast } | Ast> {
  const [box, given] = a.k === "bin" && a.op === "|" ? [a.a, a.b] : [a, null];
  const cells = box.k === "list" ? box.items : box.k === "mat" ? box.rows.flat() : [];
  if (cells.some((x) => answers(x) || (mayHold(x) && (!!given || !isRelation(x) || !!chain(x))))) {
    const cell = async (x: Ast): Promise<Ast> => {
      const r = await run(print(given ? { k: "bin", op: "|", a: x, b: given } : x));
      if (!r.ok) throw new PartError(r.error);
      if (isBox(r.output)) throw new PartError(KIND);
      return r.output;
    };
    const all: Ast[] = [];
    for (const x of cells) all.push(await cell(x));
    return { whole: box.k === "mat" ? { ...box, rows: box.rows.map((r) => r.map(() => all.shift()!)) } : { k: "list", items: all } };
  }
  const sided = (x: Ast): x is Call => x.k === "call" && (x.f === "right" || x.f === "left") && x.args.length === 1 && (answers(x.args[0]!) || isCondition(x.args[0]!));
  if (!has(a, sided)) return a;
  let joined: Ast | null = null;
  const out = await eachCall(a, async (c) => {
    if (!sided(c)) return c;
    const r = await run(print(c.args[0]!));
    if (r.ok && isRelation(r.output) && !isRelation(r.output.a)) return c.f === "right" ? r.output.b : r.output.a;
    // right(x=1 and y=2) has no one side to take.
    if (r.ok && sided(a) && isCondition(r.output)) joined = { ...c, args: [r.output] };
    return c;
  });
  return joined ? { whole: joined } : out;
}

/** The entry with a condition kept in a variable (x=1→w, then x^2|w) in its place. */
export async function namedConditions(a: Ast, run: Run): Promise<Ast> {
  if (a.k === "define" || !has(a, (x) => x.k === "bin" && x.op === "|" && conditions(x.b).some((c) => c.k === "sym"))) return a;
  const relation = (x: Ast): boolean => x.k === "bin" && (["=", "<", ">", "≤", "≥", "≠"].includes(x.op) || (x.op === "and" && relation(x.a) && relation(x.b)));
  const go = async (x: Ast): Promise<Ast> => {
    if (x.k !== "bin") return x;
    if (x.op !== "|") return { ...x, a: await go(x.a), b: await go(x.b) };
    const kept: Ast[] = [];
    for (const c of conditions(x.b)) {
      const r = c.k === "sym" ? await run(print(c)) : null;
      if (!r) kept.push(c);
      else if (r.ok && relation(r.output)) kept.push(r.output);
      else if (r.ok && r.output.k === "bin" && r.output.op === "or") kept.push(c);
      // x|true is x, and 5, or a name with nothing in it, is no condition.
      else if (!(r.ok && r.output.k === "sym" && r.output.name === "true")) throw new PartError("Error: Invalid constraint");
    }
    const inner = await go(x.a);
    return kept.length ? { ...x, a: inner, b: kept.reduce((p, q) => ({ k: "bin", op: "and", a: p, b: q })) } : inner;
  };
  return go(a);
}
const conditions = (a: Ast): Ast[] => (a.k === "bin" && a.op === "and" ? [...conditions(a.a), ...conditions(a.b)] : [a]);

/** The functions worked out element by element, two lists pair by pair. */
const PAIRS = new Set(["nCr", "nPr", "gcd", "lcm", "log", "max", "min", "char"]);
/** The distributions' values that can be a list, by position; the rest are numbers. */
const VALUES: Record<string, number> = {
  normPdf: 0, tPdf: 0, "χ²Pdf": 0, FPdf: 0, poissPdf: 1, geomPdf: 1, binomPdf: 2,
  invNorm: 0, invt: 0, "invχ²": 0, invF: 0, invBinom: -1, invBinomN: -1,
};
/** Where the cumulative ones' two bounds are: both lists or neither (the last alone where there's one bound). */
const BOUNDS: Record<string, number> = { normCdf: 0, tCdf: 0, "χ²Cdf": 0, FCdf: 0, poissCdf: 1, geomCdf: 1, binomCdf: 2 };

const threads = (f: string) => PAIRS.has(f) || f in VALUES || f in BOUNDS;

/** Commands that don't take a list, and which argument mustn't be one. */
const NO_LIST: Record<string, number> = { completeSquare: 0, isPrime: 0, round: 1 };

const isBox = (a: Ast): a is Extract<Ast, { k: "list" | "mat" }> => a.k === "list" || a.k === "mat";

/** Whether an argument may be a list or matrix, from how it's written and what its names hold. */
const boxed = (a: Ast, held: Held): boolean =>
  isBox(a) || (a.k === "sym" ? holds(a.name, held) : has(a, (x) => isBox(x) || (x.k === "sym" && holds(x.name, held)) || (x.k === "call" && listy(x, held as Ctx))));

function holds(name: string, held: Held): boolean {
  const n = RENAME_IN[name] ?? name;
  return !!(held.lists?.has(n) || held.matrices?.has(n) || held.rows?.has(n));
}

/** Whether the entry has anything elementWise() or cellsChecked() would look at, so Giac is asked about its names only then. */
export const hasParts = (a: Ast): boolean =>
  has(a, (x) => (x.k === "call" && (threads(x.f) || x.f in NO_LIST)) || isBox(x) || (x.k === "bin" && ["<", ">", "≤", "≥"].includes(x.op)));

/** A function's own definition: its parameters, and the names in it, have their values later. */
const defines = (a: Ast) => a.k === "define" || (a.k === "bin" && ((a.op === ":=" && a.a.k === "call" && a.a.f !== "index") || (a.op === "→" && a.b.k === "call" && a.b.f !== "index")));

/** nCr({4,5},2) as {nCr(4,2),nCr(5,2)}, a named or worked-out list by its values (in a definition, only one written out). */
export async function elementWise(a: Ast, held: Held, run: Run): Promise<Ast> {
  const later = defines(a);
  if (later) held = {};
  const out = await eachCall(a, async (c, bound) => {
    if (c.f in NO_LIST) {
      const x = c.args[NO_LIST[c.f]!];
      if (x && boxed(x, held)) throw new PartError(KIND);
      return c.f === "isPrime" && x?.k === "num" && !Number.isInteger(Number(x.v)) ? sym("false") : c;
    }
    // The log of a matrix is a square one's, not each number's.
    if (c.f === "ln" && c.args[0]?.k === "mat" && c.args[0].rows.length !== c.args[0].rows[0]!.length) throw new PartError(KIND);
    if (!threads(c.f) || !c.args.some((x) => boxed(x, held))) return c;
    // max({1,5}) is one number.
    if (c.args.length === 1 && c.f !== "normPdf" && c.f !== "invNorm" && c.f !== "char") return c;
    const args: Ast[] = [];
    for (const x of c.args) {
      if (isBox(x) || later || !boxed(x, held) || namesIn(x).some((n) => bound.has(n))) {
        args.push(x);
        continue;
      }
      const r = await run(print(x));
      if (!r.ok) throw new PartError(r.error);
      args.push(isBox(r.output) ? r.output : x);
    }
    const lists = args.filter(isBox);
    if (!lists.length) return c;
    if (c.f === "log" && lists.some((l) => l.k === "mat")) throw new PartError(KIND);
    if (!PAIRS.has(c.f)) {
      const first = VALUES[c.f] ?? BOUNDS[c.f]!;
      const places = c.f in BOUNDS && args.length > first + 1 ? [first, first + 1] : [first];
      if (args.some((x, i) => isBox(x) && (x.k === "mat" || !places.includes(i)))) throw new PartError(KIND);
      if (places.some((i) => !isBox(args[i]!))) throw new PartError("Error: Argument error");
    }
    const [head] = lists as [Ast & { k: "list" | "mat" }];
    if (lists.some((l) => l.k !== head.k)) throw new PartError(SIZES);
    const at = (x: Ast, i: number, j: number) => (x.k === "list" ? x.items[i]! : x.k === "mat" ? x.rows[i]![j]! : x);
    if (head.k === "list") {
      if (lists.some((l) => l.k === "list" && l.items.length !== head.items.length)) throw new PartError(SIZES);
      return { k: "list", items: head.items.map((_, i) => ({ ...c, args: args.map((x) => at(x, i, 0)) })) };
    }
    if (lists.some((l) => l.k === "mat" && (l.rows.length !== head.rows.length || l.rows[0]!.length !== head.rows[0]!.length))) throw new PartError(SIZES);
    return { k: "mat", rows: head.rows.map((r, i) => r.map((_, j) => ({ ...c, args: args.map((x) => at(x, i, j)) }))) };
  });
  return compared(out, held, run);
}

/** {1,2}≤{1,3} is {true,true}; an order between lists of different sizes, or a list and a number, is false, and so is [1,2]={1,2}. */
async function compared(a: Ast, held: Held, run: Run): Promise<Ast> {
  if (a.k === "bin" && a.op === "=" && isBox(a.a) && isBox(a.b) && a.a.k !== a.b.k) return sym("false");
  if (a.k !== "bin" || !["<", ">", "≤", "≥"].includes(a.op) || (!boxed(a.a, held) && !boxed(a.b, held))) return a;
  const side = async (x: Ast) => {
    if (x.k === "list") return x;
    const r = await run(print(x));
    if (!r.ok) throw new PartError(r.error);
    return r.output;
  };
  const [l, r] = [await side(a.a), await side(a.b)];
  if (l.k === "list" && r.k === "list" && l.items.length === r.items.length) return { k: "list", items: l.items.map((x, i) => ({ ...a, a: x, b: r.items[i]! })) };
  return (l.k === "list" || r.k === "list") && l.k !== "mat" && r.k !== "mat" ? sym("false") : a;
}

/** Whether a value in a list or matrix is itself one, from how it's written and what its names hold. */
function nested(a: Ast, held: Held): boolean {
  if (isBox(a)) return true;
  if (a.k === "sym") return holds(a.name, held);
  if (a.k === "neg") return nested(a.a, held);
  if (a.k === "bin") return ["+", "-", "*", "/", "^"].includes(a.op) && listy(a, held as Ctx);
  if (a.k !== "call") return false;
  // randInt(1,6) is one number, and left("abc",1) text.
  if (a.f === "randInt") return a.args.length > 2;
  if (["left", "right", "mid"].includes(a.f)) return !!a.args[0] && nested(a.args[0], held);
  return listy(a, held as Ctx);
}

/**
 * The entry with what its lists and matrices hold checked: a list or matrix in
 * one is refused, but for a list of lists all as long as each other, which is
 * a matrix. An = with nothing left to vary is true or false there, unless it's
 * in a command's argument, where it may be an equation to solve.
 */
export async function cellsChecked(a: Ast, held: Held, run: Run): Promise<Ast> {
  if (defines(a)) return a;
  mapAst(a, (x) => {
    if (x.k === "mat" && x.rows.some((r) => r.some((c) => nested(c, held)))) throw new PartError(KIND);
    if (x.k === "list" && x.items.some((c) => nested(c, held))) {
      const sizes = x.items.map((c) => (c.k === "list" ? c.items.length : -1));
      if (sizes.some((n) => n < 1 || n !== sizes[0])) throw new PartError(KIND);
    }
    return x;
  });
  const decided = async (x: Ast): Promise<Ast> => {
    if (x.k !== "bin" || x.op !== "=") return x;
    const r = await run(print(x));
    return r.ok && r.output.k === "sym" && ["true", "false"].includes(r.output.name) ? r.output : x;
  };
  if (a.k === "bin" && a.op === "→") return { ...a, a: await cellsChecked(a.a, held, run) };
  if (a.k === "bin" && a.op === ":=") return { ...a, b: await cellsChecked(a.b, held, run) };
  if (a.k === "list" && a.items.some((x) => x.k === "bin" && x.op === "=")) return { ...a, items: await Promise.all(a.items.map(decided)) };
  if (a.k === "mat" && a.rows.some((r) => r.some((x) => x.k === "bin" && x.op === "="))) return { ...a, rows: await Promise.all(a.rows.map((r) => Promise.all(r.map(decided)))) };
  return a;
}
