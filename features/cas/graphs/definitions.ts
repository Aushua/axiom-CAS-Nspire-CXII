// SPDX-License-Identifier: GPL-3.0-or-later
/** A Graphs page's curves as engine definitions, each page with its own names (graphs/model.ts). */
import { PICKS } from "../engine/eval-limit";
import { workedDefinition, type Giac, type Settings } from "../engine/evaluate";
import { HALF_TURN, handheldForms, translate } from "../engine/translate";
import { bin, mapAst, parse, sym, type Ast } from "../math/ast";
import { print } from "../math/print";
import type { GraphsPage } from "../state/document";
import { deName, fnName, parNames, relName } from "./model";
import { seqDefinition } from "./sequence";
import { psurfaceNames, surfaceName } from "./graph3d";

/** The settings a curve is defined in: its ° and ∠ follow the angle unit it's worked out in, the graph's or its table's (engine/translate.ts). */
export const curveSettings = (settings: Settings) => ({ ...settings, halfTurn: HALF_TURN });

/**
 * A function's text as the body of its engine definition. A condition after |
 * restricts the domain, as Define does (x²|0≤x≤3 is drawn only from 0 to 3);
 * k=… after it puts k's value in.
 */
export function fnBody(text: string, settings: Settings): string {
  const d = handheldForms({ k: "define", lhs: { k: "call", f: "f", args: [sym("x")] }, rhs: parse(text) });
  return translate(d.k === "define" ? d.rhs : d, curveSettings(settings)).giac;
}

/**
 * A curve's definition as it's sent to the engine. One with a derivative, an
 * integral or a limit of something with an angle in it is worked out in every
 * angle unit, as Define does, since Giac works those out as the curve is
 * defined and the graph and its table can each be in a unit of its own:
 * d(sin(x),x) is π·cos(x)/180 in degrees (checked on a real CX II CAS). Any
 * other is def as it is.
 */
export async function curveDefinition(def: string, texts: string | Ast, giac: Giac, settings: Settings): Promise<string> {
  const [, name, params] = /^(\w+)\(([^)]*)\):=/.exec(def) ?? [];
  if (!name || !/\b(diff|integrate|limit|series|taylor)\(/.test(def)) return def;
  try {
    const rhs = typeof texts === "string" ? parse(texts) : texts;
    const lhs = { k: "call" as const, f: name, args: params!.split(",").map((p) => sym(p === "theta" ? "θ" : p)) };
    const worked = await workedDefinition(handheldForms({ k: "define", lhs, rhs }), giac, settings);
    return worked?.includes(`:=${PICKS}`) ? worked : def;
  } catch {
    return def;
  }
}

/**
 * The engine definitions that give one Graphs page its own copies of its
 * curves (see fnName in graphs/model.ts). Used when a curve is entered and
 * when a saved document is opened.
 */
export async function pageDefinitions(page: GraphsPage, docSettings: Settings, giac: Giac): Promise<string[]> {
  const settings = curveSettings(docSettings);
  const t = (text: string) => translate(parse(text), settings).giac;
  const out: string[] = [];
  const add = async (def: string, body: string | Ast) => void out.push(await curveDefinition(def, body, giac, docSettings));
  for (const f of page.functions) {
    try {
      await add(`${fnName(page.id, f.n)}(x):=${fnBody(f.text, settings)}`, f.text);
    } catch {
      // A function that no longer parses just isn't drawn.
    }
  }
  for (const r of page.relations ?? []) {
    try {
      const ast = parse(r.text);
      if (ast.k === "bin")
        await add(
          `${relName(page.id, r.n)}(x,y):=(${translate(ast.a, settings).giac})-(${translate(ast.b, settings).giac})`,
          bin("-", ast.a, ast.b),
        );
    } catch {
      // As above.
    }
  }
  for (const c of page.parametrics ?? []) {
    try {
      const [xn, yn] = parNames(page.id, c.n, c.polar);
      const [x, y] = c.polar ? polarXY(c.x) : [c.x, c.y];
      const v = c.polar ? "theta" : "t";
      await add(`${xn}(${v}):=${t(x)}`, x);
      await add(`${yn}(${v}):=${t(y)}`, y);
    } catch {
      // As above.
    }
  }
  for (const s of page.surfaces ?? []) {
    try {
      await add(`${surfaceName(page.id, s.n)}(x,y):=${t(s.text)}`, s.text);
    } catch {
      // As above.
    }
  }
  for (const s of page.psurfaces ?? []) {
    try {
      for (const [i, name] of psurfaceNames(page.id, s.n).entries()) await add(`${name}(t,u):=${t(s.texts[i]!)}`, s.texts[i]!);
    } catch {
      // As above.
    }
  }
  for (const s of page.sequences ?? []) {
    try {
      out.push(seqDefinition(page.id, s.n, s.rhs, settings).def);
    } catch {
      // As above.
    }
  }
  for (const d of page.des ?? []) {
    try {
      out.push(deDefinition(page.id, d.n, d.y, d.rhs, settings));
    } catch {
      // As above.
    }
  }
  return out;
}

/** A polar curve's r(θ) as the pair it's drawn with: x = r·cos θ, y = r·sin θ, functions of θ (theta to Giac), so a t in r is the student's own. */
export function polarXY(r: string): [string, string] {
  return [`(${r})*cos(θ)`, `(${r})*sin(θ)`];
}

/** d1: y1′ = x·y1 becomes the slope function g…d1_(x,y) = x·y. */
export function deDefinition(page: number, n: number, y: number, rhs: string, settings: Settings): string {
  const body = mapAst(parse(rhs), (a) => (a.k === "sym" && a.name === `y${y}` ? sym("y") : a));
  return `${deName(page, n)}(x,y):=${translate(body, settings).giac}`;
}
