// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Citations in a reply: the assistant writes [cite: 1.1 entry 3] right after
 * something it took from the calculator, and the reply shows a numbered marker
 * there, with the sources listed under it (beUI's Citations). Clicking one
 * opens that page on the calculator and rings the exact thing cited, as the
 * highlight tool does: a history entry, a spreadsheet cell, a function or a
 * point on a graph, a Geometry object; a page on its own for the other apps.
 * Pure, so it's tested without the app.
 */
import { pageLabel, type CasDocument, type Page } from "../../state/document";
import { resolveHighlights, targetSaid, type HighlightInput } from "../../screen/highlights";

/** A marker's link target: #axiom-cite-<0-based index into the reply's citations>. */
export const CITE_LINK = /^#axiom-cite-(\d+)$/;

export type Cited = {
  /** The page's index in the document. */
  page: number;
  kind: Page["kind"];
  /** What to ring on the page; none for a page cited as a whole. */
  item?: HighlightInput;
  /** "1.1 Calculator · entry 3" */
  title: string;
  /** What's there, quoted: "solve(x^2=4,x) → x=-2 or x=2". */
  detail: string;
};

const APPS: Record<Page["kind"], string> = {
  calculator: "Calculator",
  graphs: "Graphs",
  lists: "Lists & Spreadsheet",
  datastats: "Data & Statistics",
  notes: "Notes",
  geometry: "Geometry",
  python: "Python",
  pyshell: "Python Shell",
  program: "Program Editor",
  unsupported: "page",
};

const SPEC = /\[cite:\s*([^\]\n]*)\]/gi;
/** A marker still arriving at the end of a streaming reply: hidden until it's whole. */
const PARTIAL = /\[(?:c(?:i(?:t(?:e(?::[^\]\n]*)?)?)?)?)?$/i;
/** Left as they are: code blocks and spans, display and inline maths, and links already made. */
const PROTECTED = /(```[\s\S]*?```|`[^`\n]*`|\$\$[\s\S]*?\$\$|\$[^$\n]+\$|\[[^\]\n]*\]\([^)\n]*\))/;
const APP_WORDS = /^(?:Lists\s*&\s*Spreadsheet|Data\s*&\s*Statistics|Python\s+Shell|Program\s+Editor|Calculator|Graphs|Lists|Notes|Geometry|Python)\b[\s,·:-]*/i;
const DROPPED = "\u0000";
const cut = (s: string, n = 90) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/** One citation, "1.2 cell B4" or "1.1 entry 3", against the document; null when it doesn't point at anything there. */
export function resolveCite(spec: string, doc: CasDocument): Cited | null {
  const m = /^(\d+\.\d+)\b[\s,·:-]*(.*)$/.exec(spec.trim());
  if (!m) return null;
  const page = doc.pages.findIndex((_, i) => pageLabel(doc, i) === m[1]);
  const p = doc.pages[page];
  if (!p) return null;
  const rest = m[2]!.replace(APP_WORDS, "").trim();
  const head = `${m[1]} ${APPS[p.kind]}`;
  if (!rest) return { page, kind: p.kind, title: head, detail: APPS[p.kind] };
  let item: HighlightInput | undefined;
  let r: RegExpExecArray | null;
  if ((r = /^(?:entry|line|#)\s*(\d+)$/i.exec(rest))) item = { entry: Number(r[1]) };
  else if (p.kind === "lists" && (r = /^(?:cell\s*)?([A-Z]\d+)$/i.exec(rest))) item = { cell: r[1]!.toUpperCase() };
  else if ((r = /^f(\d+)(?:\s*\(x\))?$/i.exec(rest))) item = { fn: Number(r[1]) };
  else if ((r = /^(?:point\s*)?\(\s*(-?\d*\.?\d+(?:e-?\d+)?)\s*,\s*(-?\d*\.?\d+(?:e-?\d+)?)\s*\)$/i.exec(rest))) item = { point: { x: Number(r[1]), y: Number(r[2]) } };
  else if (p.kind === "geometry" && (r = /^(?:object\s+|point\s+)?([A-Za-z][\w′']*)$/.exec(rest))) item = { object: r[1]!.replace(/′/g, "'") };
  if (!item) return null;
  const res = resolveHighlights(doc, [{ ...item, page, note: "cited" }]);
  if (!("highlights" in res)) return null;
  const t = res.highlights[0]!.target;
  // An empty cell holds nothing the reply could have taken from it.
  if (t.kind === "cell" && !t.text.trim()) return null;
  let detail = targetSaid(t);
  if (t.kind === "entry" && p.kind === "calculator") {
    const e = p.history[t.n - 1]!;
    detail = `${e.inputText} → ${e.error ?? e.outputText}`;
  } else if (t.kind === "cell") detail = `${targetSaid(t).replace("cell ", "")} = ${t.text}`;
  else if (t.kind === "fn") detail = `f${t.n}(x) = ${t.text}`;
  else if (t.kind === "point") detail = `(${t.x}, ${t.y})`;
  else if (t.kind === "object" && p.kind === "geometry") detail = `${p.objects.find((o) => o.id === t.id)?.kind ?? "object"} ${t.id}`;
  return { page, kind: p.kind, item, title: `${head} · ${targetSaid(t)}`, detail: cut(detail) };
}

/**
 * A reply with its citations made into links ([2](#axiom-cite-1)), numbered in
 * the order they first appear (the same thing cited twice keeps its number),
 * and the list they point into. A citation that points at nothing on the
 * calculator is left out of the text altogether, never shown raw.
 */
export function citeReply(text: string, doc: CasDocument | undefined, before: Cited[] = []): { text: string; cited: Cited[] } {
  // before: the citations of the reply's earlier paragraphs, so the numbers run on.
  const keyOf = (c: Cited) => `${c.page}:${JSON.stringify(c.item ?? null)}`;
  const cited = [...before];
  const seen = new Map(cited.map((c, i) => [keyOf(c), i]));
  const out = text
    .replace(PARTIAL, "")
    .split(PROTECTED)
    .map((bit, i) =>
      i % 2
        ? bit
        : bit.replace(SPEC, (_, spec: string) => {
            const c = doc ? resolveCite(spec, doc) : null;
            if (!c) return DROPPED;
            const key = keyOf(c);
            let k = seen.get(key);
            if (k === undefined) {
              k = cited.push(c) - 1;
              seen.set(key, k);
            }
            return `[${k + 1}](#axiom-cite-${k})`;
          })
          // A marker dropped before a full stop or comma takes the space before it too.
          .replace(/[ \t]*\u0000(?=[.,;:])/g, "")
          .replace(/\u0000/g, ""),
    )
    .join("");
  return { text: out, cited };
}
