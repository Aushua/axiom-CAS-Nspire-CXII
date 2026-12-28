// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * fMin and fMax of a function that repeats: sin(x) has its least value at
 * every (4·n−1)·π/2, not at one of them (checked on a real CX II CAS). One
 * period is searched as fMin(…)|0≤x≤T is, and each place found is written with
 * its period.
 *
 * The handheld also puts x=−∞ and x=∞ beside the places for some of these
 * (sin(x)^2, abs(sin(x))), and not for others (sin(x)^3); those aren't places
 * the value is reached, so they're left out.
 */
import { bin, mapAst, num as numeral, parse, type Ast } from "../math/ast";
import { print } from "../math/print";
import { familyText, frac, type PiFrac } from "./domain";
import type { Giac, Settings } from "./evaluate";
import { translate } from "./translate";

const TRIG = new Set(["sin", "cos", "tan", "sec", "csc", "cot"]);
const PERIOD = { rad: "2*pi", deg: "360", grad: "400" };

/** Whether `test` is true of any part of the expression. */
const has = (a: Ast, test: (x: Ast) => boolean): boolean => {
  let found = false;
  mapAst(a, (x) => {
    if (test(x)) found = true;
    return x;
  });
  return found;
};
export const uses = (a: Ast, v: string): boolean => has(a, (x) => x.k === "sym" && x.name === v);

const fraction = (x: number, largest: number, within = 1e-9): PiFrac | null => {
  for (let q = 1; q <= largest; q++) if (Math.abs(Math.round(x * q) - x * q) < within * q) return frac(Math.round(x * q), q);
  return null;
};
/** Giac can write a value it worked out with its decimal beside it, 2*pi=6.28318530718. */
export const exact = (raw: string): string => raw.replace(/=.*/, "").trim();
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

/**
 * What the function divides by, tan(x)'s cos(x) included: where one is 0 the
 * function has a pole or a gap, and either can be the place (tan(x) at π/2,
 * sin(x)/x at 0).
 */
export function divisors(f: Ast): Ast[] {
  const found: Ast[] = [];
  mapAst(f, (x) => {
    if (x.k === "bin" && x.op === "/") found.push(x.b);
    if (x.k === "bin" && x.op === "^" && (x.b.k === "neg" || (x.b.k === "num" && x.b.v.startsWith("-")))) found.push(x.a);
    if (x.k === "call" && ["tan", "sec"].includes(x.f)) found.push({ ...x, f: "cos" });
    if (x.k === "call" && ["cot", "csc"].includes(x.f)) found.push({ ...x, f: "sin" });
    return x;
  });
  return found;
}

/**
 * The period of a function of x only inside sines, cosines and tangents of
 * a·x+b, as Giac text and a number; null for one that doesn't repeat (x+sin(x),
 * sin(x²), sin(x)+sin(√(2)·x)) or has another name in it.
 */
async function periodOf(f: Ast, v: string, giac: Giac, settings: Settings, num: (e: string) => Promise<number>): Promise<{ text: string; n: number } | null> {
  const args: Ast[] = [];
  const outside = mapAst(f, (x) => (x.k === "call" && TRIG.has(x.f) && uses(x, v) ? (args.push(x.args[0]!), numeral(1)) : x));
  // An outer sine of a sine isn't a·x+b, and fails below.
  if (!args.length || has(outside, (x) => x.k === "sym" && !["π", "ℯ"].includes(x.name))) return null;
  const slopes: { text: string; n: number }[] = [];
  for (const a of args) {
    if (has(a, (x) => x.k === "sym" && x.name !== v && !["π", "ℯ"].includes(x.name))) return null;
    const at = (n: string) => `subst(${translate(a, settings).giac},${translate({ k: "sym", name: v }, settings).giac},${n})`;
    const text = exact(await giac(`normal(${at("1")}-(${at("0")}))`));
    const [n, far] = [await num(text), await num(`${at("7")}-(${at("4")})`)];
    if (!Number.isFinite(n) || !n || !(Math.abs(far - 3 * n) < 1e-9 * Math.abs(n))) return null;
    slopes.push({ text, n });
  }
  const [first] = slopes as [{ text: string; n: number }];
  const ratios = slopes.map((s) => fraction(Math.abs(s.n / first.n), 60));
  if (ratios.includes(null)) return null;
  const all = ratios as PiFrac[];
  const L = all.reduce((l, r) => (l * r.q) / gcd(l, r.q), 1);
  const common = all.reduce((g, r) => gcd(g, (r.p * L) / r.q), 0);
  const text = exact(await giac(`normal(${PERIOD[settings.angle]}*${L}/(abs(${first.text})*${common}))`));
  const n = await num(text);
  return Number.isFinite(n) && n > 0 ? { text, n } : null;
}

/** The places in x=a or x=b, or null when the answer isn't a list of them. */
export function places(a: Ast, v: string): Ast[] | null {
  if (a.k === "bin" && a.op === "or") {
    const [l, r] = [places(a.a, v), places(a.b, v)];
    return l && r && [...l, ...r];
  }
  return a.k === "bin" && a.op === "=" && a.a.k === "sym" && a.a.name === v ? [a.b] : null;
}

/**
 * Every place a repeating function is least (greatest), with n for any whole
 * number, given the search of one period; null when it doesn't repeat. A
 * condition with one end (x>0) goes on n: x=(4·n1−1)·π/2 and n1≥1.
 */
export async function periodicExtremum(
  f: Ast,
  v: string,
  ends: { lo: { n: number; closed: boolean } | null; hi: { n: number; closed: boolean } | null },
  within: (T: Ast) => Promise<Ast | null>,
  write: (raw: string, n: number) => Promise<Ast>,
  giac: Giac,
  settings: Settings,
  num: (e: string) => Promise<number>,
  count: () => Promise<number>,
): Promise<Ast | null> {
  const T = await periodOf(f, v, giac, settings, num);
  if (!T) return null;
  const one = await within(await write(T.text, 0));
  const found = one && places(one, v);
  if (!found?.length) return null;
  const at: { x: string; n: number }[] = [];
  for (const y of found) {
    const x = translate(y, settings).giac;
    at.push({ x, n: await num(x) });
  }
  if (at.some((p) => !Number.isFinite(p.n))) return null;
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6 * T.n;
  // 0 and T are one place, and places evenly spaced are one family (cos(x)^2's π/2 and 3π/2).
  let kept = at.filter((p, i) => !at.slice(0, i).some((q) => near(p.n, q.n) || near(Math.abs(p.n - q.n), T.n))).sort((p, q) => p.n - q.n);
  const even = kept.every((p, i) => !i || near(p.n - kept[i - 1]!.n, T.n / kept.length));
  const k = even ? kept.length : 1;
  if (even) kept = kept.slice(0, 1);
  const P = { text: `(${T.text})/${k}`, n: T.n / k };
  const decimal = has(f, (x) => x.k === "num" && /[.E]/.test(x.v));
  const out: Ast[] = [];
  for (const p of kept) {
    // The place nearest 0, below it where two are as near: (4·n−1)·π/2, (2·n−1)·π.
    const r = p.n / P.n;
    const whole = Math.floor(r + 0.5 + 1e-6);
    const c = p.n - whole * P.n;
    const name = `n${await count()}`;
    const share = fraction(c / P.n, 180, decimal ? 1e-6 : 1e-9);
    const inPi = fraction(P.n / Math.PI, 720);
    let value: Ast;
    if (share && inPi && !decimal) value = parse(familyText(name, inPi, frac(share.p * inPi.p, share.q * inPi.q)));
    else if (share) {
      const step = await write(`${decimal ? "evalf" : "normal"}((${P.text})/${share.q})`, 0);
      const inner = `${share.q === 1 ? "" : `${share.q}*`}${name}${share.p ? `${share.p < 0 ? "-" : "+"}${Math.abs(share.p)}` : ""}`;
      const s = print(step);
      const [top, under] = step.k === "bin" && step.op === "/" ? [print(step.a), `/${print(step.b)}`] : [s, ""];
      value = parse(top === "1" ? (under ? `(${inner})${under}` : inner) : `${top}*${share.p ? `(${inner})` : inner}${under}`);
    } else value = await write(/\d\.\d/.test(p.x) ? `(${P.text})*n_1+(${c})` : `normal((${P.text})*n_1+(${p.x})-(${whole})*(${P.text}))`, Number(name.slice(1)));
    let place: Ast = bin("=", { k: "sym", name: v }, value);
    const limit = (end: number, closed: boolean, up: boolean) => {
      const e = (end - c) / P.n;
      const near = Math.round(e);
      const m = Math.abs(e - near) < 1e-9 ? (closed ? near : near + (up ? 1 : -1)) : up ? Math.ceil(e) : Math.floor(e);
      place = bin("and", place, parse(`${name}${up ? "≥" : "≤"}${m}`));
    };
    if (ends.lo) limit(ends.lo.n, ends.lo.closed, true);
    if (ends.hi) limit(ends.hi.n, ends.hi.closed, false);
    out.push(place);
  }
  return out.reduce((l, r) => bin("or", l, r));
}
