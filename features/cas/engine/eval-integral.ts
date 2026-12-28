// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * An antiderivative as the handheld writes it (each form checked on a real
 * CX II CAS), where Giac's differs from it by a constant or by its form:
 * ∫(1/tan(x),x) is ln(|sin(x)|), ∫(cos(x)²,x) is sin(x)·cos(x)/2+x/2,
 * ∫(1/√(x²+4),x) is ln(√(x²+4)+x) and ∫(1/(x²−1),x) is one logarithm,
 * −ln(|x+1|/|x−1|)/2. Only an indefinite integral: two of these differ from
 * Giac's by a constant.
 */
import { mapAst, num, type Ast } from "../math/ast";
import { print } from "../math/print";
import { canonical, orderSum } from "./canonical";
import { spreadOut } from "./mixed";
import { content, factorsOf, isSum, over, powers, sum, terms, times, whole, type Term } from "./roots";

const bin = (op: "+" | "-" | "*" | "/" | "^", a: Ast, b: Ast): Ast => ({ k: "bin", op, a, b });
const call = (f: string, a: Ast): Ast => ({ k: "call", f, args: [a] });
const abs = (a: Ast) => call("abs", a);
const has = (a: Ast, v: string): boolean => {
  let found = false;
  mapAst(a, (x) => (x.k === "sym" && x.name === v && (found = true), x));
  return found;
};

/** m of m·v+b, or null. */
function slope(u: Ast, v: string): Ast | null {
  const mine = spreadOut(u)?.filter(({ t }) => has(t, v));
  if (mine?.length !== 1) return null;
  const { top, below, sign } = factorsOf(mine[0]!.t);
  if (top.filter((x) => x.k === "sym" && x.name === v).length !== 1 || [...top, ...below].filter((x) => has(x, v)).length !== 1) return null;
  const m = over(times(top.filter((x) => !has(x, v))), times(below));
  return sign.neg !== mine[0]!.neg ? { k: "neg", a: m } : m;
}

/** k/sin(u), k/cos(u) and k/tan(u). */
function reciprocal(f: Ast, v: string): Ast | null {
  const { top, below, sign } = factorsOf(f);
  const of = below.find((x) => has(x, v));
  if (!of || of.k !== "call" || !["sin", "cos", "tan"].includes(of.f) || [...top, ...below].filter((x) => has(x, v)).length !== 1) return null;
  const u = of.args[0]!;
  const m = slope(u, v);
  if (!m) return null;
  const [s, c, one] = [call("sin", u), call("cos", u), num("1")];
  const inside = of.f === "tan" ? abs(s) : of.f === "sin" ? bin("/", abs(s), bin("+", c, one)) : { k: "neg" as const, a: bin("/", abs(c), bin("-", s, one)) };
  const by = factorsOf(m);
  const out = over(times([...top, ...by.below, call("ln", inside)]), times([...below.filter((x) => x !== of), ...by.top]));
  return sign.neg !== by.sign.neg ? { k: "neg", a: out } : out;
}

/** −ln(|√(x²+4)−x|) is ln(√(x²+4)+x) and a constant: the two brackets multiply to 4. */
function rootLogs(out: Ast, v: string): Ast {
  return mapAst(out, (x) => {
    const s = x.k === "call" && x.f === "ln" && x.args[0]!.k === "call" && x.args[0]!.f === "abs" ? x.args[0]!.args[0]! : null;
    if (!s || s.k !== "bin" || s.op !== "-" || s.a.k !== "call" || s.a.f !== "√") return x;
    const rest = spreadOut(bin("-", s.a.args[0]!, times([s.b, s.b])));
    if (!rest || rest.some(({ t }) => has(t, v))) return x;
    return { k: "neg", a: call("ln", bin("+", s.a, s.b)) };
  });
}

/** sin(2·x)/4 is sin(x)·cos(x)/2 where the integrand is of x, and cos(2·x)/8 is cos(x)²/4 and a constant. */
function halfAngles(out: Ast, f: Ast): Ast {
  const angles = (a: Ast) => {
    const at = new Map<string, Ast>();
    mapAst(a, (x) => (x.k === "call" && (x.f === "sin" || x.f === "cos") && at.set(print(canonical(x.args[0]!)), x.args[0]!), x));
    return at;
  };
  const [given, made] = [angles(f), angles(out)];
  if (given.size !== 1 || [...made.keys()].some((k) => given.has(k) && made.size > 2)) return out;
  const [u] = given.values();
  const double = print(canonical(times([num("2"), u!])));
  const twice = [...made.keys()].filter((k) => k === double || sameSum(k, double, made, u!));
  if (twice.length !== 1 || [...made.keys()].some((k) => k !== twice[0] && !given.has(k))) return out;
  const each = spreadOut(out);
  if (!each) return out;
  const is = (x: Ast, name: string) => x.k === "call" && x.f === name && print(canonical(x.args[0]!)) === twice[0];
  const ts: Term[] = [];
  for (const { neg, t } of each) {
    const { top, below, sign } = factorsOf(t);
    const at = top.findIndex((x) => is(x, "sin") || is(x, "cos"));
    const rest = top.filter((_, i) => i !== at);
    if (at < 0) {
      ts.push({ neg, t });
      continue;
    }
    // Only beside a number is the 1 of 2·cos(u)²−1 a constant.
    if (is(top[at]!, "cos") && rest.some((x) => whole(x) === null)) return out;
    const now = is(top[at]!, "sin") ? [num("2"), call("sin", u!), call("cos", u!)] : [num("2"), bin("^", call("cos", u!), num("2"))];
    ts.push({ neg: neg !== sign.neg, t: over(times([...now, ...rest]), times(below)) });
  }
  return sum(ts);
}
/** 2·x−2 for 2·(x−1). */
function sameSum(k: string, _double: string, made: Map<string, Ast>, u: Ast): boolean {
  const left = spreadOut(bin("-", made.get(k)!, times([num("2"), u])));
  return !!left && left.length === 0;
}

const gcd = (m: bigint, n: bigint): bigint => (n ? gcd(n, m % n) : m);

/** n/d·sin(u)^s·cos(u)^c, or n/d·x with x set. */
type Wave = { n: bigint; d: bigint; s: number; c: number; x?: boolean };
/** ∫sin(u)^m·cos(u)^n du by the reduction the handheld follows, a power of the sine at a time and then of the cosine. */
function waves(m: number, n: number): Wave[] {
  const one = (k: number, d: number, s: number, c: number): Wave => ({ n: BigInt(k), d: BigInt(d), s, c });
  const less = (k: number, d: number, rest: Wave[]) => rest.map((w) => ({ ...w, n: w.n * BigInt(k), d: w.d * BigInt(d) }));
  if (m === 1) return [one(-1, n + 1, 0, n + 1)];
  if (n === 1) return [one(1, m + 1, m + 1, 0)];
  if (m > 1) return [one(-1, m + n, m - 1, n + 1), ...less(m - 1, m + n, waves(m - 2, n))];
  return n ? [one(1, n, 1, n - 1), ...less(n - 1, n, waves(0, n - 2))] : [{ ...one(1, 1, 0, 0), x: true }];
}

/**
 * k·sin(u)^m·cos(u)^n: ∫(sin(x)^3,x) is (−sin(x)²/3−2/3)·cos(x), ∫(cos(x)^3,x)
 * is sin(x)·cos(x)²/3+2·sin(x)/3 and ∫(sin(x)·cos(x),x) is −cos(x)²/2. Terms
 * with the same power of the cosine share it; three or more with a sine in
 * each, and any with a number outside, are one product over one denominator.
 */
function wavePowers(f: Ast, v: string): Ast | null {
  const { top, below, sign } = factorsOf(f);
  const ps = powers(top.filter((x) => has(x, v)));
  const of = (name: string) => [...ps.values()].filter((p) => p.of.k === "call" && p.of.f === name);
  const [sines, cosines] = [of("sin"), of("cos")];
  const [m, n] = [sines[0]?.n ?? 0, cosines[0]?.n ?? 0];
  if (below.some((x) => has(x, v)) || sines.length > 1 || cosines.length > 1 || sines.length + cosines.length !== ps.size || m > 20 || n > 20) return null;
  const angles = [...sines, ...cosines].map((p) => (p.of as Extract<Ast, { k: "call" }>).args[0]!);
  const u = angles[0];
  if (!u || angles.some((a) => print(a) !== print(u)) || m + n < 2 || (m + n === 2 && m !== 1)) return null;
  const by = slope(u, v);
  if (!by) return null;

  const side = (xs: Ast[]) => ({ n: xs.reduce((k, x) => k * (whole(x) ?? 1n), 1n), rest: xs.filter((x) => whole(x) === null) });
  const [m1, k1, k2] = [factorsOf(by), side(top.filter((x) => !has(x, v))), side(below)];
  const [up, down] = [side(m1.below), side(m1.top)];
  const outside = k1.n !== 1n || k2.n !== 1n || k1.rest.length + k2.rest.length > 0 || sign.neg;
  const [S, C, X]: [Ast, Ast, Ast] = [call("sin", u), call("cos", u), { k: "sym", name: v }];
  const raise = (a: Ast, p: number): Ast[] => (p === 0 ? [] : p === 1 ? [a] : [bin("^", a, num(String(p)))]);
  const size = (k: bigint) => (k < 0n ? -k : k);

  // Each term with the slope and the number outside worked in, in lowest terms; the x of ∫1 has no slope under it.
  const all = waves(m, n).map((w): Wave => {
    const [a, b] = [w.n * k1.n * (w.x ? 1n : up.n) * (sign.neg ? -1n : 1n) * (m1.sign.neg && !w.x ? -1n : 1n), w.d * k2.n * (w.x ? 1n : down.n)];
    const g = gcd(size(a), b);
    return { ...w, n: a / g, d: b / g };
  });
  const letters = { top: [...k1.rest, ...up.rest], below: [...k2.rest, ...down.rest] };
  // A slope of letters under the sines and not under the x: only as separate terms.
  if (outside && up.rest.length + down.rest.length && all.some((w) => w.x)) return null;
  const term = (w: Wave, fs: Ast[], own = false): Term => {
    const [t, b] = own || w.x ? [[], []] : [letters.top, letters.below];
    const n = size(w.n);
    return { neg: w.n < 0n, t: over(times([...(n === 1n && t.length + fs.length ? [] : [num(String(n))]), ...t, ...fs]), times([...(w.d === 1n ? [] : [num(String(w.d))]), ...b])) };
  };
  /** The terms over one denominator, what they share outside: −sin(x)·(3·cos(x)⁴−cos(x)²−2)/15. */
  const product = (ws: Wave[], common: number, own = false): Term => {
    const d = ws.reduce((k, w) => (k * w.d) / gcd(k, w.d), 1n);
    const ns = ws.map((w) => (w.n * d) / w.d);
    const g = ns.reduce((k, x) => gcd(k, size(x)), 0n);
    const neg = ns[0]! < 0n;
    const cosine = Math.min(...ws.map((w) => (w.x ? 0 : w.c)));
    const inner = (s: number, c: number) =>
      sum(grouped(ws.map((w, i) => ({ ...w, n: (neg ? -ns[i]! : ns[i]!) / g, d: 1n, s: w.s - s, c: w.c - c })), true));
    return { ...term({ n: neg ? -g : g, d, s: 0, c: 0 }, [...raise(S, common), inner(common, cosine), ...raise(C, cosine)], own) };
  };
  /** Terms side by side, those with the same power of the cosine sharing it; own: inside a product, which has the letters outside. */
  const grouped = (ws: Wave[], own = false): Term[] => {
    const out: Term[] = [];
    for (const w of ws) {
      const mine = w.x ? [w] : ws.filter((x) => !x.x && x.c === w.c);
      if (mine[0] !== w) continue;
      const common = Math.min(...mine.map((x) => x.s));
      if (mine.length === 1 || !w.c) out.push(...mine.map((x) => term(x, x.x ? [X] : [...raise(S, x.s), ...raise(C, x.c)], own)));
      else if (common && (mine.length > 2 || own)) out.push(product(mine, common, own));
      else out.push({ neg: false, t: times([sum(mine.map((x) => term(x, raise(S, x.s), own))), ...raise(C, w.c)]) });
    }
    return out;
  };
  const shared = Math.min(...all.map((w) => (w.x ? 0 : w.s)));
  if (all.length > 1 && (outside || (all.length > 2 && shared))) return sum([product(all, shared)]);
  const ts = grouped(all);
  // 5·x/16 leads what's taken from it.
  return sum(ts.length === 2 && ts[0]!.neg && !ts[1]!.neg ? [ts[1]!, ts[0]!] : ts);
}

/** a·ln(|p|)−b·ln(|q|) as one logarithm. */
function oneLog(out: Ast, f: Ast): Ast {
  type Log = { n: bigint; d: bigint; of: Ast };
  const [logs, others]: [Log[], Term[]] = [[], []];
  for (const { neg, t } of (isSum(out) ? terms(out) : terms(out).flatMap(({ neg, t }) => (/ln\(.*ln\(/.test(print(t)) ? (spreadOut(t)?.map((x) => ({ neg: neg !== x.neg, t: x.t })) ?? [{ neg, t }]) : [{ neg, t }])))) {
    const { top, below, sign } = factorsOf(t);
    const at = top.find((x) => x.k === "call" && x.f === "ln" && x.args[0]!.k === "call" && x.args[0]!.f === "abs");
    const rest = [...top.filter((x) => x !== at), ...below];
    if (!at || rest.some((x) => whole(x) === null)) {
      others.push({ neg, t });
      continue;
    }
    const n = top.reduce((m, x) => m * (whole(x) ?? 1n), 1n);
    // |x−2/3| is |3·x−2| and a constant.
    const inner = ((at as Extract<Ast, { k: "call" }>).args[0] as Extract<Ast, { k: "call" }>).args[0]!;
    const c = isSum(inner) ? content(orderSum(inner, false, false)) : null;
    logs.push({ n: neg !== sign.neg ? -n : n, d: below.reduce((m, x) => m * (whole(x) ?? 1n), 1n), of: c?.v && c.q !== 1n && c.p === 1n && !c.shared.length ? c.v : inner });
  }
  if (logs.length < 2) return out;
  const d = logs.reduce((m, l) => (m * l.d) / gcd(m, l.d), 1n);
  const ks = logs.map((l) => (l.n * d) / l.d);
  const g = ks.reduce((m, k) => gcd(m, k < 0n ? -k : k), 0n);
  const mixed = ks.some((k) => k < 0n) && ks.some((k) => k > 0n);
  const { below, sign } = factorsOf(canonical(f));
  // Of a bracket factored for it, 1/(x²−1), the one below leads.
  const factored = below.length === 1 && isSum(below[0]!);
  const minus = ks.every((k) => k < 0n) || (mixed && logs.length === 2 && ks[0] === -ks[1]! && factored !== sign.neg);
  const side = (up: boolean): Ast[] => {
    const mine = logs.map((l, i) => ({ of: l.of, k: (minus ? -ks[i]! : ks[i]!) / g })).filter(({ k }) => (up ? k > 0n : k < 0n));
    const size = (k: bigint) => (k < 0n ? -k : k);
    const [odd, even] = [mine.filter(({ k }) => k % 2n), mine.filter(({ k }) => !(k % 2n))];
    const raise = ({ of, k }: { of: Ast; k: bigint }): Ast => (size(k) === 1n ? of : bin("^", of, num(String(size(k)))));
    return [...even.map(raise), ...(odd.length ? [abs(times(odd.map(raise)))] : [])];
  };
  const log = call("ln", over(times(side(true)), times(side(false))));
  const t = over(times([...(g === 1n ? [] : [num(String(g))]), log]), num(String(d)));
  return sum([{ neg: minus, t }, ...others]);
}

/** Giac's antiderivative out of f, by v, written so. */
export function integralWritten(f: Ast, v: string, out: Ast): Ast {
  const table = reciprocal(canonical(f), v);
  if (table) return canonical(table);
  const waved = wavePowers(canonical(f), v);
  if (waved) return waved;
  const now = oneLog(halfAngles(rootLogs(out, v), f), f);
  return print(now) === print(out) ? out : canonical(now);
}
