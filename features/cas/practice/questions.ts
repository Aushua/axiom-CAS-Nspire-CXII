// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Practice's questions: made fresh from a seed, each with the answer it
 * expects (in the calculator's linear syntax), how that answer is checked
 * (addons/kit/check.ts), the form it must take, and a hint. Pure.
 */
export type Topic = "derivative" | "integral" | "equation" | "expand" | "fraction";

export const TOPICS: { id: Topic; name: string }[] = [
  { id: "derivative", name: "Derivatives" },
  { id: "integral", name: "Antiderivatives" },
  { id: "equation", name: "Equations" },
  { id: "expand", name: "Expanding" },
  { id: "fraction", name: "Fractions" },
];

export type Question = {
  topic: Topic;
  /** What to do, in words. */
  prompt: string;
  /** The maths it's about, drawn as the calculator draws it. */
  math: string;
  /** The answer it expects (one of them, for values). */
  answer: string;
  /** expr: equal as expressions; antiderivative: equal up to a constant; values: the same set of values. */
  check: "expr" | "antiderivative" | "values";
  values?: string[];
  /** The form an answer must have, beyond being equal: no brackets (expanded), or one fraction. */
  form?: "expanded" | "fraction";
  hint: string;
};

/** A small seeded generator (mulberry32), so a seed always makes the same question. */
export function rng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  /** A whole number in lo…hi, never 0. */
  const nz = (lo: number, hi: number) => {
    for (;;) {
      const n = int(lo, hi);
      if (n !== 0) return n;
    }
  };
  const pick = <T,>(xs: readonly T[]) => xs[int(0, xs.length - 1)]!;
  return { next, int, nz, pick };
}

/** Terms joined with their signs: [[3,"x^2"],[-5,"x"],[2,""]] → 3*x^2-5*x+2. */
export function poly(terms: [number, string][]): string {
  let s = "";
  for (const [c, body] of terms) {
    if (c === 0) continue;
    const mag = Math.abs(c);
    const coef = body && mag === 1 ? "" : String(mag);
    const t = coef && body ? `${coef}*${body}` : coef || body;
    s += c < 0 ? `-${t}` : s ? `+${t}` : t;
  }
  return s || "0";
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
/** p/q in lowest terms, sign in front: "-3/4", or "2" when it's whole. */
export function fraction(p: number, q: number): string {
  const g = gcd(p, q) || 1;
  let [n, d] = [p / g, q / g];
  if (d < 0) [n, d] = [-n, -d];
  return d === 1 ? String(n) : `${n}/${d}`;
}

/** (x+a) with the sign written properly. */
const lin = (k: number, a: number) => `(${poly([[k, "x"], [a, ""]])})`;

function derivative(r: ReturnType<typeof rng>): Question {
  const base = { topic: "derivative" as const, prompt: "Differentiate with respect to x.", check: "expr" as const };
  switch (r.int(0, 5)) {
    case 0: {
      const [a, n, b, c] = [r.nz(-9, 9), r.int(2, 5), r.nz(-9, 9), r.int(-9, 9)];
      return { ...base, math: poly([[a, `x^${n}`], [b, "x"], [c, ""]]), answer: poly([[a * n, n === 2 ? "x" : `x^${n - 1}`], [b, ""]]), hint: "Each term: bring the power down and take one off it. A constant goes." };
    }
    case 1: {
      const [a, k] = [r.nz(-6, 6), r.int(2, 6)];
      return { ...base, math: poly([[a, `sin(${k}*x)`]]), answer: poly([[a * k, `cos(${k}*x)`]]), hint: "sin becomes cos, and the chain rule multiplies by the number in front of x." };
    }
    case 2: {
      const [a, k] = [r.nz(-6, 6), r.nz(-5, 5)];
      return { ...base, math: poly([[a, `ℯ^(${k}*x)`]]), answer: poly([[a * k, `ℯ^(${k}*x)`]]), hint: "ℯ^(kx) stays as it is, multiplied by k." };
    }
    case 3: {
      const k = r.int(2, 9);
      return { ...base, math: `ln(${k}*x)`, answer: "1/x", hint: "ln(kx) = ln(k) + ln(x), and ln(k) is a constant." };
    }
    case 4: {
      const [n, k] = [r.int(2, 4), r.nz(-3, 3)];
      return {
        ...base,
        math: `x^${n}*ℯ^(${k}*x)`,
        answer: poly([[n, `${n === 2 ? "x" : `x^${n - 1}`}*ℯ^(${k}*x)`], [k, `x^${n}*ℯ^(${k}*x)`]]),
        hint: "Product rule: the first times the derivative of the second, plus the second times the derivative of the first.",
      };
    }
    default: {
      const [a, b, n] = [r.int(2, 5), r.nz(-7, 7), r.int(3, 6)];
      return { ...base, math: `${lin(a, b)}^${n}`, answer: `${n * a}*${lin(a, b)}^${n - 1}`, hint: "Chain rule: the power comes down and drops by one, then multiply by the derivative of the bracket." };
    }
  }
}

function integral(r: ReturnType<typeof rng>): Question {
  const base = { topic: "integral" as const, prompt: "Find an antiderivative (any +c is fine).", check: "antiderivative" as const };
  switch (r.int(0, 4)) {
    case 0: {
      const n = r.int(1, 4);
      const a = (n + 1) * r.nz(-4, 4);
      return { ...base, math: poly([[a, n === 1 ? "x" : `x^${n}`]]), answer: poly([[a / (n + 1), `x^${n + 1}`]]), hint: "Add one to the power, then divide by the new power." };
    }
    case 1: {
      const k = r.int(2, 5);
      return { ...base, math: `cos(${k}*x)`, answer: `${fraction(1, k)}*sin(${k}*x)`, hint: "cos comes from sin; divide by the number in front of x." };
    }
    case 2: {
      const k = r.nz(-4, 4);
      return { ...base, math: `ℯ^(${k}*x)`, answer: `${fraction(1, k)}*ℯ^(${k}*x)`, hint: "ℯ^(kx) stays, divided by k." };
    }
    case 3: {
      const a = r.int(2, 9);
      return { ...base, math: `${a}/x`, answer: `${a}*ln(x)`, hint: "1/x comes from ln(x)." };
    }
    default: {
      const [a, b, c] = [3 * r.nz(-3, 3), 2 * r.nz(-4, 4), r.nz(-9, 9)];
      return { ...base, math: poly([[a, "x^2"], [b, "x"], [c, ""]]), answer: poly([[a / 3, "x^3"], [b / 2, "x^2"], [c, "x"]]), hint: "Term by term: add one to each power and divide by it. A constant c becomes c·x." };
    }
  }
}

function equation(r: ReturnType<typeof rng>): Question {
  const base = { topic: "equation" as const, check: "values" as const };
  switch (r.int(0, 2)) {
    case 0: {
      const [x, a, b] = [r.int(-9, 9), r.nz(-7, 7), r.int(-12, 12)];
      return { ...base, prompt: "Solve for x.", math: `${poly([[a, "x"], [b, ""]])}=${a * x + b}`, answer: String(x), values: [String(x)], hint: "Move the constant across, then divide by the number in front of x." };
    }
    case 1: {
      const p = r.int(-8, 8);
      let q = r.int(-8, 8);
      if (q === p) q = p + 1;
      return {
        ...base,
        prompt: "Solve for x. Give every solution, separated by commas.",
        math: `${poly([[1, "x^2"], [-(p + q), "x"], [p * q, ""]])}=0`,
        answer: `{${p},${q}}`,
        values: [String(p), String(q)],
        hint: "Find two numbers that multiply to the constant and add to the middle coefficient, then factorise.",
      };
    }
    default: {
      const [b, n] = [r.pick([2, 3, 5, 10]), r.int(2, 4)];
      return { ...base, prompt: "Solve for x.", math: `${b}^x=${b ** n}`, answer: String(n), values: [String(n)], hint: `Write the right side as a power of ${b}.` };
    }
  }
}

function expand(r: ReturnType<typeof rng>): Question {
  const base = { topic: "expand" as const, prompt: "Expand and simplify.", check: "expr" as const, form: "expanded" as const };
  if (r.next() < 0.6) {
    const [a, b] = [r.nz(-9, 9), r.nz(-9, 9)];
    return { ...base, math: `${lin(1, a)}*${lin(1, b)}`, answer: poly([[1, "x^2"], [a + b, "x"], [a * b, ""]]), hint: "Multiply each term in the first bracket by each in the second, then collect the x terms." };
  }
  const [k, b] = [r.int(2, 5), r.nz(-6, 6)];
  return { ...base, math: `${lin(k, b)}^2`, answer: poly([[k * k, "x^2"], [2 * k * b, "x"], [b * b, ""]]), hint: "(a+b)² = a² + 2ab + b²." };
}

function fractions(r: ReturnType<typeof rng>): Question {
  const base = { topic: "fraction" as const, prompt: "Work out, as one fraction in lowest terms.", check: "expr" as const, form: "fraction" as const };
  // Proper fractions, as a worksheet would give.
  const [b, d] = [r.int(2, 12), r.int(2, 12)];
  const [a, c] = [r.int(1, b - 1), r.int(1, d - 1)];
  const op = r.pick(["+", "-", "*", "/"] as const);
  const [p, q] = op === "+" ? [a * d + c * b, b * d] : op === "-" ? [a * d - c * b, b * d] : op === "*" ? [a * c, b * d] : [a * d, b * c];
  return {
    ...base,
    // Brackets only where they're needed: a/b/c/d isn't a fraction divided by a fraction.
    math: op === "/" ? `(${a}/${b})/(${c}/${d})` : `${a}/${b}${op}${c}/${d}`,
    answer: fraction(p, q),
    hint: op === "+" || op === "-" ? "Use a common denominator, then simplify." : op === "*" ? "Multiply the tops and the bottoms, then simplify." : "Dividing is multiplying by the second fraction flipped.",
  };
}

const MAKERS: Record<Topic, (r: ReturnType<typeof rng>) => Question> = { derivative, integral, equation, expand, fraction: fractions };

export function question(topic: Topic, seed: number): Question {
  return MAKERS[topic](rng(seed));
}

/** Whether the answer has the form the question asks for, before it's checked for being right. */
export function formProblem(q: Question, answer: string): string | null {
  const a = answer.replace(/\s+/g, "");
  if (!a) return "Type an answer first.";
  if (q.form === "expanded" && /[()]/.test(a)) return "Expand it fully: no brackets in the answer.";
  if (q.form === "fraction" && !/^-?\d+(\/\d+)?$/.test(a)) return "Give one fraction, like 7/12 (or a whole number).";
  const m = q.form === "fraction" ? /^-?(\d+)\/(\d+)$/.exec(a) : null;
  if (m && gcd(Number(m[1]), Number(m[2])) > 1) return "Nearly: simplify the fraction to lowest terms.";
  return null;
}
