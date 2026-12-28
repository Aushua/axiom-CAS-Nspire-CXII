// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Numbers that keep their exact form where it's a sum of fractions times
 * square roots (8·√3/3+1), for the results the handheld writes exactly on a
 * graph (Analyze Conics). Each has its decimal value too, which is all that's
 * left of one that has no such form (√(1+√2)) or came from a decimal.
 */

type Frac = { n: bigint; d: bigint };
/** A fraction for each number under a root, 1 for the plain part. */
type Exact = Map<bigint, Frac>;
export type Surd = { v: number; exact: Exact | null };

const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a);
const frac = (n: bigint, d: bigint): Frac => {
  const g = gcd(n, d) * (d < 0n ? -1n : 1n);
  return { n: n / g, d: d / g };
};
/** Past this the exact form is no use to read, and a square root's factors take too long to find. */
const LONG = 10n ** 12n;

/** n = k²·m with m free of squares. */
function squares(n: bigint): { k: bigint; m: bigint } {
  let k = 1n;
  let m = n;
  for (let p = 2n; p * p <= m; p++) while (m % (p * p) === 0n) [m, k] = [m / (p * p), k * p];
  return { k, m };
}

function surd(v: number, terms: Iterable<[bigint, Frac]>): Surd {
  const exact: Exact = new Map();
  for (const [r, f] of terms) {
    const was = exact.get(r);
    const sum = was ? frac(was.n * f.d + f.n * was.d, was.d * f.d) : f;
    if (sum.n) exact.set(r, sum);
    else exact.delete(r);
  }
  const long = [...exact].some(([r, f]) => r > LONG || f.d > LONG || f.n > LONG || f.n < -LONG);
  return { v: exact.size ? v : 0, exact: long ? null : exact };
}
const inexact = (v: number): Surd => ({ v, exact: null });

/** A whole number or a fraction as the engine writes it ("-3/4") exactly; anything else only as its value. */
export function readSurd(text: string, value: number): Surd {
  const m = /^\(?([-+]?\d+)(?:\/(\d+))?\)?$/.exec(text.trim());
  return m && m[2] !== "0" ? surd(value, [[1n, frac(BigInt(m[1]!), BigInt(m[2] ?? "1"))]]) : inexact(value);
}
export const whole = (n: number): Surd => surd(n, n ? [[1n, { n: BigInt(n), d: 1n }]] : []);

export const add = (a: Surd, b: Surd): Surd => (a.exact && b.exact ? surd(a.v + b.v, [...a.exact, ...b.exact]) : inexact(a.v + b.v));
export const neg = (a: Surd): Surd => times(a, whole(-1));
export const sub = (a: Surd, b: Surd): Surd => add(a, neg(b));
export function times(a: Surd, b: Surd): Surd {
  if (!a.exact || !b.exact) return inexact(a.v * b.v);
  const terms: [bigint, Frac][] = [];
  for (const [r, f] of a.exact)
    for (const [s, g] of b.exact) {
      // √r·√s = g·√(rs/g²), both free of squares.
      const k = gcd(r, s);
      terms.push([(r / k) * (s / k), frac(f.n * g.n * k, f.d * g.d)]);
    }
  return surd(a.v * b.v, terms);
}
export function over(a: Surd, b: Surd): Surd {
  const [term, more] = [...(b.exact ?? [])];
  if (!term || more) return inexact(a.v / b.v);
  // 1/(f·√r) = √r/(f·r)
  const [r, f] = term;
  const inverse = surd(1 / b.v, [[r, frac(f.d, f.n * r)]]);
  return { ...times(a, inverse), v: a.v / b.v };
}
export function root(a: Surd): Surd {
  const v = Math.sqrt(a.v);
  if (a.exact?.size === 0) return whole(0);
  const f = a.exact?.size === 1 ? a.exact.get(1n) : undefined;
  if (!f || f.n < 0n || f.n * f.d > LONG) return inexact(v);
  const { k, m } = squares(f.n * f.d);
  return surd(v, [[m, frac(k, f.d)]]);
}

/**
 * The exact form as it's typed, or null: positive terms first and roots before
 * the plain number, as the handheld orders them (2·√3+1, but 1−2·√3).
 */
export function surdText(a: Surd): string | null {
  if (!a.exact) return null;
  const terms = [...a.exact].sort(([r, f], [s, g]) => Number(g.n > 0n) - Number(f.n > 0n) || (r === s ? 0 : r > s ? -1 : 1));
  if (!terms.length) return "0";
  return terms
    .map(([r, f], i) => {
      const n = f.n < 0n ? -f.n : f.n;
      const top = r === 1n ? `${n}` : n === 1n ? `√(${r})` : `${n}*√(${r})`;
      return `${f.n < 0n ? "-" : i ? "+" : ""}${top}${f.d === 1n ? "" : `/${f.d}`}`;
    })
    .join("");
}
