// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The general solutions of a sine, cosine or tangent equation, as the handheld
 * gives them (checked on a real CX II CAS):
 * - with one end to the domain, which n are in it: solve(sin(x)=−1,x)|x>0 is
 *   x=2·n1·π−π/2 and n1≥1;
 * - of an equation with a decimal in it, every one of them, in decimals:
 *   solve(sin(x)=0.3,x) is x=6.28319·n1+0.304693 or x=6.28319·n1+2.8369, where
 *   Giac gives the two of one period;
 * - zeros too: zeros(sin(x),x) is {n1·π}, and with |x>0 {piecewise(n1·π,n1≥1)}.
 */
import { bin, mapAst, num, sym, type Ast, type BinOp } from "../math/ast";
import { print } from "../math/print";
import { parts, places, waves } from "./eval-extremum";
import type { EvalResult, Giac, Settings } from "./evaluate";
import { format, shownDecimal } from "./format";
import { translate } from "./translate";

const conjuncts = (a: Ast): Ast[] => (a.k === "bin" && a.op === "and" ? [...conjuncts(a.a), ...conjuncts(a.b)] : [a]);
const join = (all: Ast[], op: BinOp): Ast => all.reduce((l, r) => bin(op, l, r));

/** The one n1, n2 … in a value with no other name in it. */
function counter(a: Ast): string | null {
  const names = new Set<string>();
  mapAst(a, (x) => (x.k === "sym" && !["π", "ℯ", "∞"].includes(x.name) && names.add(x.name), x));
  const [n] = names;
  return names.size === 1 && /^n\d+$/.test(n!) ? n! : null;
}

/** A family's values for n from `from`, as numbers (NaN where it isn't real). */
async function run(value: Ast, n: string, from: number, count: number, giac: Giac, settings: Settings): Promise<number[]> {
  const at = translate(mapAst(value, (x) => (x.k === "sym" && x.name === n ? sym("Fam_") : x)), settings).giac;
  const raw = (await giac(`evalf(makelist(unapply(subst(${at},Fam_,K_+(${from})),K_),0,${count - 1}))`)).trim();
  return raw.replace(/^(list)?\[|\]$/g, "").split(",").map((y) => Number(y.trim() || NaN));
}

type End = { op: string; at: number };

/** The conditions on x that one number each settles (x>0, π≤x, x≠2); null for any other. */
async function endsOf(cond: Ast, v: string, giac: Giac, settings: Settings): Promise<End[] | null> {
  const turned: Record<string, string> = { "<": ">", ">": "<", "≤": "≥", "≥": "≤", "≠": "≠" };
  const ends: End[] = [];
  for (const c of conjuncts(cond)) {
    if (c.k !== "bin" || !(c.op in turned)) return null;
    const [op, other] = c.a.k === "sym" && c.a.name === v ? [c.op, c.b] : c.b.k === "sym" && c.b.name === v ? [turned[c.op]!, c.a] : ["", c.a];
    const at = op ? Number((await giac(`evalf(${translate(other, settings).giac})`)).trim()) : NaN;
    if (!Number.isFinite(at)) return null;
    ends.push({ op, at });
  }
  return ends;
}

const meets = (x: number, e: End): boolean => {
  const gap = 1e-10 * Math.max(1, Math.abs(e.at));
  if (e.op === "≠") return Math.abs(x - e.at) > gap;
  if (e.op === ">") return x > e.at + gap;
  if (e.op === "<") return x < e.at - gap;
  return e.op === "≥" ? x >= e.at - gap : x <= e.at + gap;
};

/**
 * A solution's families with the n that meet the domain beside each, repeats
 * dropped (360·n−90 and 360·n+270). A family whose n don't run on from one
 * number, or that has another name in it, stays as it is.
 */
export async function familiesWithin(out: Ast, cond: Ast | null, v: string, giac: Giac, settings: Settings): Promise<Ast> {
  const all = parts(out);
  const ends = cond && (await endsOf(cond, v, giac, settings));
  const kept: Ast[] = [];
  const seen: { P: number; c: number }[] = [];
  for (const p of all) {
    const value = places(p, v)?.[0];
    const n = value && counter(value);
    if (!n) {
      kept.push(p);
      continue;
    }
    const [c, one, two] = (await run(value, n, 0, 3, giac, settings)) as [number, number, number];
    const P = one - c;
    const even = Math.abs(two - one - P) < 1e-9 * Math.abs(P);
    if (even) {
      const near = (x: number) => Math.abs(x - Math.round(x)) < 1e-9;
      if (seen.some((s) => Math.abs(Math.abs(s.P) - Math.abs(P)) < 1e-9 * Math.abs(P) && near((s.c - c) / P))) continue;
      seen.push({ P, c });
    }
    if (!ends) {
      kept.push(p);
      continue;
    }
    // Looked at around where the domain starts: x>1000 is n≥160.
    const mid = even ? Math.round((ends.find((e) => e.op !== "≠") ?? ends[0]!).at / P - c / P) : 0;
    const xs = await run(value, n, mid - 40, 81, giac, settings);
    const inside = xs.map((x) => Number.isFinite(x) && ends.every((e) => meets(x, e)));
    const [low, high] = [inside.indexOf(true), inside.lastIndexOf(true)];
    const holes = inside.flatMap((ok, i) => (!ok && i > low && i < high ? [i] : []));
    if (low < 0 || holes.length > 2 || (low > 0 && high < 80)) {
      kept.push(p);
      continue;
    }
    const say = (op: BinOp, i: number) => bin(op, sym(n), i + mid - 40 < 0 ? { k: "neg", a: num(40 - mid - i) } : num(i + mid - 40));
    kept.push(join([p, ...(low > 0 ? [say("≥", low)] : []), ...(high < 80 ? [say("≤", high)] : []), ...holes.map((i) => say("≠", i))], "and"));
  }
  return kept.length === all.length && kept.every((p, i) => p === all[i]) ? out : join(kept, "or");
}

/**
 * solve of a wave with a decimal in it, and zeros of one, from the exact
 * solve; null where that has no families (and for a domain with two ends,
 * which has its solutions listed).
 */
export async function waveSolutions(a: Ast, giac: Giac, settings: Settings, evaluate: (text: string) => Promise<EvalResult>, own: (a: Ast) => boolean): Promise<Ast | null> {
  const cond = a.k === "bin" && a.op === "|" ? a.b : null;
  let call = a.k === "bin" && a.op === "|" ? a.a : a;
  if (call.k !== "call" || !["solve", "zeros"].includes(call.f) || call.args.length !== 2 || call.args[1]!.k !== "sym") return null;
  const [given, x] = call.args as [Ast, Ast & { k: "sym" }];
  // An integral to the unknown isn't asked for: of a piecewise, Giac throws and the engine is lost.
  const integral = (y: Ast) => {
    let found = false;
    mapAst(y, (z) => {
      if (z.k === "call" && (z.f === "∫" || z.f === "integral") && z.args.length === 4) found = true;
      return z;
    });
    return found;
  };
  // A function of the student's own, by what's in it.
  const body = async (y: Ast): Promise<Ast> => {
    if (!own(y) || integral(y)) return y;
    const raw = await giac(translate(y, settings).giac);
    return /error|piecewise/i.test(raw) ? y : format(raw, { hint: "plain", digits: 12, angle: settings.angle });
  };
  const f = given.k === "bin" && given.op === "=" ? { ...given, a: await body(given.a), b: await body(given.b) } : await body(given);
  call = { ...call, args: [f, x] };
  if (!waves(f, x.name) || (call.f === "solve" && !(f.k === "bin" && f.op === "="))) return null;
  const isDecimal = (y: Ast) => y.k === "num" && /[.E]/.test(y.v);
  let decimal = false;
  const exact = mapAst(cond ? bin("|", call, cond) : call, (y) => {
    if (y.k !== "num" || !isDecimal(y)) return y;
    decimal = true;
    const [, whole, part = "", e = "0"] = /^(\d*)\.?(\d*)(?:E([-+]?\d+))?$/.exec(y.v) ?? [];
    const power = Number(e) - part.length;
    const digits = String(BigInt(`${whole ?? ""}${part}` || "0"));
    return whole === undefined || Math.abs(power) > 15 ? y : power < 0 ? bin("/", num(digits), num(`1${"0".repeat(-power)}`)) : num(`${digits}${"0".repeat(power)}`);
  });
  if (call.f === "solve" && !decimal) return null;
  const ends = cond && (await endsOf(cond, x.name, giac, settings));
  if (cond && (!ends || (ends.some((e) => /[>≥]/.test(e.op)) && ends.some((e) => /[<≤]/.test(e.op))))) return null;
  // The equation, and the domain, whose n are beside each family (familiesWithin).
  const [asked, under] = exact.k === "bin" && exact.op === "|" ? [exact.a, `|${print(exact.b)}`] : [exact, ""];
  const g = (asked as Ast & { k: "call" }).args[0]!;
  const r = await evaluate(`solve(${print(call.f === "zeros" ? bin("=", g, num(0)) : g)},${x.name})${under}`);
  if (!r.ok) return null;
  const found: Ast[][] = [];
  let family = false;
  for (const p of parts(r.output)) {
    const [at, ...when] = conjuncts(p);
    let value = places(at!, x.name)?.[0];
    if (!value) return null;
    const n = counter(value);
    if (n) family = true;
    if (decimal) {
      const [c, one, two] = (await run(value, n ?? "", 0, 3, giac, settings)) as [number, number, number];
      const P = one - c;
      if (!Number.isFinite(P) || Math.abs(two - one - P) > 1e-9 * Math.abs(P)) return null;
      const step = bin("*", shownDecimal(P, settings.digits), sym(n ?? ""));
      value = !n ? shownDecimal(c, settings.digits) : Math.abs(c) < 1e-12 ? step : bin(c < 0 ? "-" : "+", step, shownDecimal(Math.abs(c), settings.digits));
    }
    found.push([value, ...when]);
  }
  if (!family) return null;
  if (call.f === "solve") return join(found.map(([value, ...when]) => join([bin("=", x, value!), ...when], "and")), "or");
  return { k: "list", items: found.map(([value, ...when]) => (when.length ? { k: "call", f: "piecewise", args: [value!, join(when, "and")] } : value!)) };
}
