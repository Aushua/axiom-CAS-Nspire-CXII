// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What Analyze Graph found and left on a Graphs page, in the handheld's
 * TI.GeoGrapher card, both ways: written for geographer-write.ts and read for
 * geographer.ts. Checked on a real CX II CAS, which opens these files and goes
 * on working each result out again as its graph changes.
 *
 *   - A zero, minimum, maximum or inflection is a point on the graph (pgrng)
 *     holding the bounds it was looked for between and which it is (poi, in
 *     POI's order); an intersection is one on two graphs (pggrng). Its label
 *     is Coordinates and Equations': a number for x, one for y and a text.
 *   - An integral or a bounded area is two points on the x axis (pton_a), its
 *     value (intg_g from the graph and the two points, area_gg from both
 *     graphs), a text showing it and the shading (a hint, integral_hint or area_hint).
 *
 * Analyze Conics' results are the handheld's own work on a relation and aren't
 * the same set (it marks two vertices of an ellipse where Axiom marks four),
 * so they're only counted.
 */
import { evalNumber, geoFormat } from "../geometry/numeric";
import type { Mark } from "../graphs/model";
import type { GraphsPage } from "../state/document";
import type { RawObj } from "./geographer";
import { ggNum, pageSurface, textWidth, toPage, type GgObjects } from "./geographer-write";
import { angleOf } from "./geometry-write";
import { TI_E } from "./ti-text";

type PointMark = Extract<Mark, { kind: "point" }>;
type AreaMark = Extract<Mark, { kind: "area" }>;

/** Which feature a point is, by the card's poi (1 a zero …). */
const POI = ["zero", "minimum", "maximum", "inflection", "intersection"];
/** A line of text's height on the page (cm). */
const TEXT_H = 2.2138364779874;

/** The functions a page graphs as one curve each: a family's (a list of them) has no graph of its own for a mark to be on. */
const curves = (p: GraphsPage) => new Set(p.functions.filter((f) => !/[{}]/.test(f.text)).map((f) => f.n));

/** Whether the card can carry a mark: on a function, with the second function an intersection or a bounded area needs. */
function writable(p: GraphsPage, m: Mark): m is PointMark | AreaMark {
  if (m.kind !== "point" && m.kind !== "area") return false;
  const on = curves(p);
  if (!on.has(m.fn) || (m.other !== undefined && !on.has(m.other))) return false;
  return m.kind === "area" || (m.rel === undefined && (m.title !== "intersection" || m.other !== undefined));
}

/** How many of a page's marks its card can't carry. */
export const marksUnwritten = (p: GraphsPage) => p.marks.filter((m) => !writable(p, m)).length;

/** Each mark the card can carry. graphs: the card's id for each function; degree: a degree in the file's Graphing Angle. */
export function markObjects(objs: GgObjects, axes: { system: number; x: number }, graphs: ReadonlyMap<number, number>, p: GraphsPage, degree: number): void {
  const w = p.window;
  const point = (how: [string, string], par: number[], x: number, y: number) => {
    const at = toPage(w, { x, y });
    return objs.add("point", how, par, [
      ["x", ggNum(at.x)],
      ["y", ggNum(at.y)],
      ["acol", 65536],
      ["adst", 0],
      ["ansy", 0],
      ["asho", 1],
      ["aloc", 0],
      ["stat", 0],
    ]);
  };
  const number = (how: string | [string, string], par: number[], v: number, colour: number) =>
    objs.add("number", how, par, [
      ["num", ggNum(v)],
      ["cpr", 0],
      ["anst", 0],
      ["apre", 4],
      ["aloc", 0],
      ["asho", 1],
      ["acol", colour],
      ["tge", ""],
      ["anfc", 1],
      ["lbl", ""],
      ["stat", 16],
    ]);
  /** A result's words, their top-left corner at (x, y) of the graph and dy cm from there. */
  const text = (how: [string, string], par: number[], chrs: string, width: number, x: number, y: number, dy = 0) => {
    const at = toPage(w, { x, y });
    objs.add("text", how, par, [
      ["chrs", chrs],
      ["deta", 1],
      ["atta", 1],
      ["x", ggNum(at.x)],
      ["y", ggNum(at.y + dy)],
      ["w", ggNum(width)],
      ["h", ggNum(TEXT_H)],
      ["atco", 1],
      ["afon", 0],
      ["asho", 1],
      ["ldis", 0],
      ["stat", 0],
    ]);
  };

  for (const m of p.marks) {
    if (!writable(p, m)) continue;
    const on = [m.fn, ...(m.other === undefined ? [] : [m.other])].map((n) => graphs.get(n)!);
    if (m.kind === "area") {
      const ends = [m.a, m.b].map((x) => point(["pton_a", `<gg:type>1</gg:type><gg:t>${ggNum(x)}</gg:t><gg:aani>0</gg:aani><gg:aanb>0</gg:aanb><gg:sg>0</gg:sg>`], [axes.x], x, 0));
      const value = number(m.other === undefined ? "intg_g" : "area_gg", [...on, ...ends], m.value, 0);
      // The handheld writes the value halfway along, down from the (first) graph.
      const mid = (m.a + m.b) / 2;
      const y = evalNumber(p.functions.find((f) => f.n === m.fn)!.text, { x: mid }, angleOf(degree));
      const words = geoFormat(m.value);
      text(["text_", "<gg:dx>0</gg:dx><gg:dy>0</gg:dy><gg:t>0.5</gg:t>"], [value], `1 1 1 0 0 1 ${words}\n`, textWidth(words), mid, Number.isFinite(y) ? y : 0);
      objs.add(m.other === undefined ? "integral_hint" : "area_hint", m.other === undefined ? "intg_hint" : "area_gg_hint", [...on, ...ends, value], [
        ["alco", 65536],
        // Light grey; a fill has the lowest bit of its green flipped, as a line has its red's.
        ["afco", 0xc0c0c0 ^ 0x000100],
        ["apst", 0],
        ["avst", 0],
        ["apth", 0],
        ["asho", 1],
      ]);
      continue;
    }
    const poi = POI.indexOf(m.title ?? "") + 1;
    // Bounds to look between: the student's own, or for a mark from before they were kept, close about the point.
    const [lo, hi] = m.within ?? [m.x - (w.xmax - w.xmin) / 200, m.x + (w.xmax - w.xmin) / 200];
    const at = point(
      poi
        ? [m.other === undefined ? "pgrng" : "pggrng", `<gg:min>${ggNum(lo)}</gg:min><gg:max>${ggNum(hi)}</gg:max><gg:poi>${poi}</gg:poi><gg:rgt>1</gg:rgt><gg:frtx>0</gg:frtx><gg:frty>0</gg:frty><gg:scdx>0</gg:scdx><gg:scdy>0</gg:scdy>`]
        : ["pton_g", `<gg:t>${ggNum(m.x)}</gg:t><gg:rstv>0</gg:rstv><gg:eqnm>1</gg:eqnm><gg:gcrx>0</gg:gcrx><gg:gcry>0</gg:gcry><gg:aani>0</gg:aani><gg:aanb>0</gg:aanb><gg:sg>0</gg:sg>`],
      poi ? on : on.slice(0, 1),
      m.x,
      m.y,
    );
    const xy = [m.x, m.y].map((v, i) => number(["coord_p", `<gg:ty>${i}</gg:ty>`], [at, axes.system], v, 65536));
    const [x, y] = [geoFormat(m.x), geoFormat(m.y)];
    const dy = -0.3;
    // Five runs, as Coordinates and Equations' (geometry-write.ts).
    const runs = `4 1 2 1 0 0 (\n1 2 1 0 0 1 ${x}\n5 3 2 1 0 0 ,\n2 4 1 0 0 2 ${y}\n3 5 2 1 0 0 )\n`;
    const corner = m.y + (dy * (w.ymax - w.ymin)) / pageSurface.h;
    text(["an_text_", `<gg:dx>0</gg:dx><gg:dy>${ggNum(dy)}</gg:dy><gg:t>0</gg:t><gg:px>${ggNum(m.x)}</gg:px><gg:py>${ggNum(corner)}</gg:py>`], [...xy, axes.system], runs, textWidth(`(${x},${y})`), m.x, m.y, dy);
  }
}

/**
 * The marks a card holds, and the ids of the objects that make them up, which
 * aren't then read as a construction. A result the student changed or built on
 * (its label deleted, something hidden, a segment from the point) is left to
 * be read as points and values, as is one on a graph Axiom has no function for.
 */
export function readMarks(raw: RawObj[]): { marks: Mark[]; taken: Set<string> } {
  const byId = new Map(raw.map((o) => [o.fields.id ?? "", o]));
  const parents = (o: RawObj | undefined) => (o?.fields.par ?? "").split(/\s+/).filter(Boolean);
  const children = new Map<string, RawObj[]>();
  for (const o of raw) for (const id of new Set(parents(o))) children.set(id, [...(children.get(id) ?? []), o]);
  const under = (o: RawObj) => children.get(o.fields.id ?? "") ?? [];
  const num = (s: string | undefined) => (s === undefined || !s.trim() ? NaN : Number(s.replace(/−/g, "-").replaceAll(TI_E, "E")));
  const functionOf = (id: string | undefined) => {
    const graph = byId.get(id ?? "");
    const n = graph?.type === "graph" ? /^f(\d+)$/.exec(byId.get(parents(graph)[1] ?? "")?.fields.lbl?.trim() ?? "") : null;
    return n ? Number(n[1]) : undefined;
  };
  const marks: Mark[] = [];
  const taken = new Set<string>();
  /** Take a mark if its objects are all shown and nothing else is built on them. */
  const take = (m: Mark, of: RawObj[]) => {
    const own = new Set(of);
    if (of.some((o) => o.fields.asho === "0" || o.fields.lhf?.trim() || under(o).some((c) => !own.has(c)))) return;
    marks.push(m);
    for (const o of of) taken.add(o.fields.id ?? "");
  };

  for (const o of raw) {
    const on = parents(o);
    const [fn, second] = [functionOf(on[0]), functionOf(on[1])];
    if (o.type === "point" && ("pgrng" in o.fields || "pggrng" in o.fields)) {
      const how = "pgrng" in o.fields ? "pgrng" : "pggrng";
      const title = POI[num(o.fields[`${how}.poi`]) - 1];
      const [lo, hi] = [num(o.fields[`${how}.min`]), num(o.fields[`${how}.max`])];
      const coords = under(o).filter((c) => c.type === "number" && c.fields.coord_p !== undefined);
      const [x, y] = ["0", "1"].map((ty) => num(coords.find((c) => c.fields["coord_p.ty"] === ty)?.fields.num));
      const label = coords[0] && under(coords[0]).find((c) => c.type === "text");
      if (!title || fn === undefined || (how === "pggrng" && second === undefined) || !label || coords.length !== 2 || ![x, y, lo, hi].every(Number.isFinite)) continue;
      take({ kind: "point", fn, x: x!, y: y!, title, within: [lo, hi], ...(second === undefined ? {} : { other: second }) }, [o, ...coords, label]);
    }
    if (o.type === "number" && ("intg_g" in o.fields || "area_gg" in o.fields)) {
      const both = "area_gg" in o.fields;
      const ends = on.slice(both ? 2 : 1).map((id) => byId.get(id));
      const [a, b] = ends.map((e) => num(e?.fields["pton_a.t"]));
      const value = num(o.fields.num);
      const shown = under(o);
      if (fn === undefined || (both && second === undefined) || ends.length !== 2 || !ends.every((e) => e?.fields["pton_a.type"] === "1") || ![a, b, value].every(Number.isFinite)) continue;
      if (!["text", both ? "area_hint" : "integral_hint"].every((t) => shown.some((c) => c.type === t))) continue;
      take({ kind: "area", fn, a: a!, b: b!, value, ...(both ? { other: second! } : {}) }, [o, ...(ends as RawObj[]), ...shown]);
    }
  }
  return { marks, taken };
}

/**
 * Whether the handheld is showing a mark it saved. When a graph changes so
 * that a result is gone (no zero between its bounds any more), the handheld
 * hides the point but saves its last place, with nothing in the file to say so
 * (checked on a real CX II CAS): it's then no longer on its graph. A function
 * that can't be worked out here is taken at the file's word.
 */
export function onItsGraph(m: Mark, functions: GraphsPage["functions"], degree: number): boolean {
  if (m.kind !== "point") return true;
  return [m.fn, m.other].every((n) => {
    const f = functions.find((g) => g.n === n);
    const y = f ? evalNumber(f.text, { x: m.x }, angleOf(degree)) : NaN;
    return !Number.isFinite(y) || Math.abs(y - m.y) <= 1e-4 * Math.max(1, Math.abs(y));
  });
}
