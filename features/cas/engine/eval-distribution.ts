// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What a distribution takes and what it's 0 for, as the handheld has it
 * (checked on a real CX II CAS), where Giac gives undef, an error or a
 * negative probability:
 *
 * - More successes than trials, fewer than none, or a first success before
 *   the first trial can't happen: binomPdf(2,0.9,8) is 0.
 * - Cdf bounds past the ends are cut to them, and only the whole numbers
 *   between them count: binomCdf(2,0.9,−3,1) is binomCdf(2,0.9,0,1), and
 *   geomCdf(0.3,2.5,4.5) is P(X=3 or 4).
 * - A probability over 1, a trial count that isn't whole, a standard
 *   deviation of 0 or less, or bounds the wrong way round is a domain error.
 */
import { mapAst, type Ast } from "../math/ast";
import { numericValue } from "./format";

export class DistributionError extends Error {
  constructor() {
    super("Error: Domain error");
  }
}

type Call = Extract<Ast, { k: "call" }>;
const NONE: Ast = { k: "num", v: "0." };
const number = (n: number): Ast => (n < 0 ? { k: "neg", a: { k: "num", v: String(-n) } } : { k: "num", v: String(n) });
const demand = (ok: boolean) => {
  if (!ok) throw new DistributionError();
};

/** The counted ones: how many parameters come first, the least value, and the greatest from the parameters (checked too). */
const COUNTED: Record<string, { first: number; least: number; most: (p: number[]) => number }> = {
  binom: { first: 2, least: 0, most: ([n, p]) => (demand(Number.isInteger(n) && n! >= 0 && p! >= 0 && p! <= 1), n!) },
  poiss: { first: 1, least: 0, most: ([mean]) => (demand(mean! > 0), Infinity) },
  geom: { first: 1, least: 1, most: ([p]) => (demand(p! >= 0 && p! <= 1), Infinity) },
};

function counted(x: Call, kind: string, pdf: boolean, value: (a: Ast) => number): Ast {
  const { first, least, most } = COUNTED[kind]!;
  const parameters = x.args.slice(0, first).map(value);
  if (parameters.some(Number.isNaN)) return x;
  const top = most(parameters);
  const rest = x.args.slice(first);
  if (!rest.length) return x;
  if (pdf) {
    const one = (k: Ast): Ast => {
      const n = value(k);
      if (Number.isNaN(n)) return { ...x, args: [...x.args.slice(0, first), k] };
      demand(Number.isInteger(n));
      if (n < least || n > top) return NONE;
      // Giac has no geometric with p=1, a success at once.
      return kind === "geom" && parameters[0] === 1 ? (n === 1 ? { k: "num", v: "1." } : NONE) : { ...x, args: [...x.args.slice(0, first), k] };
    };
    const [k] = rest;
    if (k!.k !== "list") return one(k!);
    const items = k!.items.map(one);
    return items.every((y) => y.k === "call") ? x : { k: "list", items };
  }
  const [lo, hi] = rest.length === 1 ? [least, value(rest[0]!)] : rest.map(value);
  if (Number.isNaN(lo) || Number.isNaN(hi)) return x;
  demand(Number.isFinite(lo) && Number.isFinite(hi) && lo! <= hi!);
  const [from, to] = [Math.max(Math.ceil(lo!), least), Math.min(Math.floor(hi!), top)];
  if (from > to) return NONE;
  if (rest.length === 1 || (from === lo && to === hi)) return x;
  return { ...x, args: [...x.args.slice(0, first), number(from), number(to)] };
}

/** The entry with its distributions' numbers put right; the same one if they are. Throws DistributionError. */
export function distributions(a: Ast, value: (a: Ast) => number = numericValue): Ast {
  return mapAst(a, (x) => {
    if (x.k !== "call") return x;
    const m = /^(binom|poiss|geom)([PC])df$/.exec(x.f);
    if (m && x.args.length <= COUNTED[m[1]!]!.first + (m[2] === "P" ? 1 : 2)) return counted(x, m[1]!, m[2] === "P", value);
    const at = (i: number, otherwise: number) => (x.args[i] ? value(x.args[i]!) : otherwise);
    // NaN (a letter, ∞) passes each of these.
    if (x.f === "normPdf") demand(!(at(2, 1) <= 0));
    if (x.f === "normCdf") demand(!(at(3, 1) <= 0));
    if (x.f === "tCdf" || x.f === "χ²Cdf" || x.f === "FCdf") demand(!(at(0, NaN) > at(1, NaN)));
    if (x.f === "χ²Pdf" && at(0, NaN) < 0 && at(1, NaN) > 0) return NONE;
    return x;
  });
}

/** Whether an entry has any of these in it. */
export function hasDistribution(a: Ast): boolean {
  let found = false;
  mapAst(a, (x) => {
    if (x.k === "call" && /^(binom|poiss|geom|norm|t|χ²|F)[PC]df$/.test(x.f)) found = true;
    return x;
  });
  return found;
}
