// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What the handheld refuses that the engine can still work out (each checked
 * on a real CX II CAS): a condition after | that's an item of a list, i where
 * a variable goes, and a store inside anything else (a program with one in it
 * wouldn't open there either). Only an entry typed on a Calculator page, or a
 * program stored from its editor, is refused: a Notes box or a column of a
 * document saved before works on as it did, and so does a function in it.
 */
import { isCommand, mapAst, parse, type Ast } from "../math/ast";
import { number } from "./conditions";
import { readDefinition } from "./program";

const SYNTAX = "Error: Syntax";
const NAME = "Error: That name can't be used";
const VARIABLE = "Error: Expected a variable name";
const ITEM = "Error: An item of a list or matrix can't be the condition after |. Store it in a variable first";
const CONDITION = "Error: Invalid constraint";

/** Names that are values already, so no Local, parameter or store can have them. */
const TAKEN = new Set(["i", "π", "pi", "ans"]);

const conjuncts = (a: Ast): Ast[] => (a.k === "bin" && a.op === "and" ? [...conjuncts(a.a), ...conjuncts(a.b)] : [a]);
const isI = (a: Ast | undefined): boolean => a?.k === "sym" && a.name === "i";
/** i or a number where a command wants its variable: taylor(x^2,2,2) has none. */
const isValue = (a: Ast | undefined): boolean => isI(a) || a?.k === "num";

/** Whether something is stored anywhere but by the whole entry: 1+(2→b), a:=b:=2, 2→b|x=1. */
function storesInside(a: Ast): boolean {
  if (a.k === "bin" && a.op === ":") return storesInside(a.a) || storesInside(a.b);
  const isStore = (x: Ast) => x.k === "bin" && (x.op === "→" || x.op === ":=");
  let stores = isStore(a) ? -1 : 0;
  mapAst(a, (x) => (isStore(x) && stores++, x));
  return stores > 0;
}

/** Disp x→b, Return b:=2 or If x→b Then, in a line of a program; or a store inside its expression. */
function lineStoresInside(line: string): boolean {
  if (/^\s*(Disp|DispAt|Text|Wait|Return|If|ElseIf|While|For)\b/i.test(line)) return /→|:=/.test(line.replace(/"(?:[^"]|"")*"/g, ""));
  try {
    return storesInside(parse(line));
  } catch {
    // Another statement, or a syntax error the program's own reading reports.
    return false;
  }
}

/** Why the handheld refuses a condition after |, or null: x=l[1] is one, l[1] isn't, whatever it holds. */
function conditionRefused(c: Ast): string | null {
  if (c.k === "call" && c.f === "index") return c.args[0]?.k === "sym" ? ITEM : CONDITION;
  if (c.k === "call" && !isCommand(c.f)) return CONDITION;
  // 5=5 says nothing of a name.
  if (c.k === "bin" && c.op === "=" && number(c.a) !== null && number(c.b) !== null) return CONDITION;
  return ["num", "str", "list", "mat"].includes(c.k) ? CONDITION : null;
}

/** An entry or a program as it was typed: the error the handheld answers it with, or null. args: where a command takes its variable. */
export function typedRefusal(text: string, args: Record<string, number[]>): string | null {
  let block: ReturnType<typeof readDefinition>;
  let a: Ast | null = null;
  try {
    block = readDefinition(text);
    if (!block) a = parse(text);
  } catch {
    // A syntax error, which the entry's own reading reports.
    return null;
  }
  if (block) {
    if (block.params.some((p) => TAKEN.has(p))) return NAME;
    for (const line of block.lines) {
      const local = /^\s*Local\s+(.+)$/i.exec(line)?.[1];
      if (local?.split(",").some((n) => TAKEN.has(n.trim()))) return NAME;
      if (/→\s*i\s*$/.test(line) || /^\s*i\s*:=/.test(line)) return NAME;
      if (lineStoresInside(line)) return SYNTAX;
    }
    return null;
  }
  if (!a) return null;
  if (storesInside(a)) return SYNTAX;
  const to = a.k === "define" ? a.lhs : a.k === "bin" && (a.op === "→" || a.op === ":=") ? (a.op === "→" ? a.b : a.a) : null;
  if (isI(to ?? undefined) || (to?.k === "call" && to.f !== "index" && [{ k: "sym", name: to.f } as Ast, ...to.args].some((p) => p.k === "sym" && TAKEN.has(p.name)))) return NAME;
  // What's in a function is looked at when it's called.
  if (to?.k === "call" && to.f !== "index") return null;
  let error: string | null = null;
  mapAst(a, (x) => {
    if (x.k === "bin" && x.op === "|") for (const c of conjuncts(x.b)) error ??= conditionRefused(c);
    if (x.k === "call" && x.f === "DelVar" && x.args.some(isI)) error ??= VARIABLE;
    if (x.k === "call" && (args[x.f] ?? []).some((n) => isValue(x.args[n]) || (x.args[n]?.k === "list" && (x.args[n] as Extract<Ast, { k: "list" }>).items.some(isI)))) error ??= VARIABLE;
    return x;
  });
  return error;
}
