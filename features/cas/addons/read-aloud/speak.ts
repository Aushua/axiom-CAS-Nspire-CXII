// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What Read Aloud says: the calculator's linear maths turned into words a
 * voice reads properly ("x^2=4" as "x squared equals 4"), cut into sentences
 * so each can be spoken, and followed, on its own. Pure, so the wording is
 * tested rather than guessed at.
 */

/** Names a voice would spell out letter by letter. */
const NAMES: Record<string, string> = {
  sin: "sine of",
  cos: "cosine of",
  tan: "tangent of",
  csc: "cosecant of",
  sec: "secant of",
  cot: "cotangent of",
  arcsin: "arc sine of",
  arccos: "arc cosine of",
  arctan: "arc tangent of",
  sinh: "hyperbolic sine of",
  cosh: "hyperbolic cosine of",
  tanh: "hyperbolic tangent of",
  ln: "natural log of",
  log: "log of",
  abs: "absolute value of",
  sqrt: "square root of",
  gcd: "greatest common divisor",
  lcm: "lowest common multiple",
  det: "determinant",
  inv: "inverse of",
  transpose: "transpose of",
  sum: "the sum of",
  product: "the product of",
  factor: "factor",
  expand: "expand",
  solve: "solve",
  zeros: "zeros of",
  degree: "degree of",
};

/** Signs a voice reads badly or not at all. Applied in this order: a power before a bracket, a name before its bracket. */
const SIGNS: [RegExp, string][] = [
  [/:=/g, " becomes "],
  [/→/g, " becomes "],
  [/\^\(([^)]*)\)/g, " to the power of $1 "],
  [/\^2(?![0-9])/g, " squared "],
  [/\^3(?![0-9])/g, " cubed "],
  [/\^/g, " to the power of "],
  [/√/g, " square root of "],
  [/[×*·]/g, " times "],
  [/÷/g, " divided by "],
  [/\//g, " over "],
  [/[−–-]/g, " minus "],
  [/\+/g, " plus "],
  [/≤/g, " is less than or equal to "],
  [/≥/g, " is greater than or equal to "],
  [/≠/g, " is not equal to "],
  [/=/g, " equals "],
  [/</g, " is less than "],
  [/>/g, " is greater than "],
  [/π/g, " pi "],
  [/ℯ/g, " e "],
  [/∞/g, " infinity "],
  [/θ/g, " theta "],
  [/α/g, " alpha "],
  [/β/g, " beta "],
  [/μ/g, " mu "],
  [/σ/g, " sigma "],
  [/λ/g, " lambda "],
  [/φ/g, " phi "],
  [/Δ/g, " delta "],
  [/∠/g, " angle "],
  [/°/g, " degrees "],
  [/[()[\]]/g, " "],
];

/** The text as a voice should read it. */
export function readable(text: string): string {
  let out = text.replace(/\b([a-zA-Z]+)\b(?=\s*\()/g, (name) => NAMES[name.toLowerCase()] ?? name);
  for (const [re, word] of SIGNS) out = out.replace(re, word);
  // A bracket turned into a space can leave one before a full stop.
  return out.replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
}

/** One sentence at a time: a full stop, a colon, a semicolon or a new line ends one. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?;:])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** The sentences to say for a piece of the calculator's text. */
export const said = (text: string): string[] => sentences(readable(text));
