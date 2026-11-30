// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A document as a handout: each chosen page becomes a section (Calculator
 * entries as numbered questions, with or without their answers; Notes as
 * paragraphs; Lists as a table; Graphs as their functions; Python and
 * programs as code), written out as HTML to print, Markdown or LaTeX. Pure.
 */
import { pageLabel, type CasDocument, type NotesRun, type Page } from "../state/document";
import { escapeHtml } from "../addons/kit/files";
import { latexOf, mathmlOf } from "../addons/kit/math";

type Block =
  | { kind: "question"; input: string; answer?: string; error?: string }
  | { kind: "para"; parts: ({ text: string } | { math: string; out?: string })[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "functions"; items: { name: string; math: string }[] }
  | { kind: "code"; text: string; python?: true }
  | { kind: "note"; text: string };

export type Section = { label: string; blocks: Block[] };
export type Options = { title: string; answers: boolean; pages: number[] };

export const APP_NAMES: Record<Page["kind"], string> = {
  calculator: "Calculator",
  graphs: "Graphs",
  lists: "Lists & Spreadsheet",
  python: "Python",
  pyshell: "Python Shell",
  notes: "Notes",
  unsupported: "Page",
  datastats: "Data & Statistics",
  geometry: "Geometry",
  program: "Program Editor",
};

/** Whether a page has anything a handout can show. */
export const printable = (p: Page) => p.kind !== "pyshell" && p.kind !== "unsupported";

function runs(paras: NotesRun[][], answers: boolean): Block[] {
  return paras
    .map((para): Block => ({
      kind: "para",
      parts: para.flatMap((r): ({ text: string } | { math: string; out?: string })[] => {
        if (typeof r === "string") return [{ text: r }];
        if ("math" in r) return [{ math: r.math, ...(answers && r.out && !r.hideOut ? { out: r.out } : {}) }];
        if ("text" in r) return [{ text: r.text }];
        if ("chem" in r) return [{ text: r.chem }];
        return [];
      }),
    }))
    .filter((b) => b.kind === "para" && b.parts.some((p) => ("text" in p ? p.text.trim() : true)));
}

function blocks(p: Page, answers: boolean): Block[] {
  switch (p.kind) {
    case "calculator":
      return p.history.map((h) => ({
        kind: "question",
        input: h.inputText,
        ...(answers && !h.error ? { answer: h.outputText } : {}),
        ...(answers && h.error ? { error: h.error } : {}),
      }));
    case "notes":
      return runs(p.paras, answers);
    case "lists": {
      const cols = p.cols.filter((c) => c.name || c.cells.some(Boolean));
      if (!cols.length) return [];
      const n = Math.max(...cols.map((c) => (c.values ?? c.cells).length));
      const rows = Array.from({ length: n }, (_, i) => cols.map((c) => (c.values ?? c.cells)[i] ?? ""));
      return [{ kind: "table", head: cols.map((c, i) => c.name || String.fromCharCode(65 + i)), rows: answers ? rows : rows.map((r) => r.map((v, j) => (cols[j]!.formula ? "" : v))) }];
    }
    case "graphs": {
      const items = p.functions.filter((f) => f.text.trim()).map((f) => ({ name: `f${f.n}(x)`, math: f.text }));
      return items.length ? [{ kind: "functions", items }] : [];
    }
    case "python":
      return [{ kind: "code", text: p.source, python: true }];
    case "program":
      return [{ kind: "code", text: p.source }];
    case "geometry":
      return [{ kind: "note", text: `A Geometry construction of ${p.objects.length} objects: open the document in Axiom to see it.` }];
    case "datastats":
      return [{ kind: "note", text: `A plot of ${[p.x, p.y].filter(Boolean).join(" against ") || "the problem's lists"}.` }];
    default:
      return [];
  }
}

export function sections(doc: CasDocument, o: Options): Section[] {
  return o.pages
    .map((i) => ({ i, p: doc.pages[i] }))
    .filter((x): x is { i: number; p: Page } => Boolean(x.p && printable(x.p)))
    .map(({ i, p }) => ({ label: `${pageLabel(doc, i)} ${APP_NAMES[p.kind]}`, blocks: blocks(p, o.answers) }))
    .filter((s) => s.blocks.length);
}

const date = () => new Date().toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });

export function toHtml(doc: CasDocument, o: Options): string {
  const m = (t: string) => mathmlOf(t);
  const body = sections(doc, o).map((s) => {
    const out: string[] = [`<h2>${escapeHtml(s.label)}</h2>`];
    const qs = s.blocks.filter((b) => b.kind === "question");
    if (qs.length) {
      out.push(
        "<ol>" +
          qs.map((q) => `<li>${m(q.input)}${q.answer ? ` <span class="answer">= ${m(q.answer)}</span>` : q.error ? ` <span class="answer">${escapeHtml(q.error)}</span>` : o.answers ? "" : '<span class="blank"></span>'}</li>`).join("") +
          "</ol>",
      );
    }
    for (const b of s.blocks) {
      if (b.kind === "para") out.push(`<p>${b.parts.map((p) => ("text" in p ? escapeHtml(p.text) : m(p.math) + (p.out ? ` = ${m(p.out)}` : ""))).join("")}</p>`);
      if (b.kind === "table") out.push(`<table><tr>${b.head.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}</tr>${b.rows.map((r) => `<tr>${r.map((v) => `<td>${escapeHtml(v)}</td>`).join("")}</tr>`).join("")}</table>`);
      if (b.kind === "functions") out.push(`<ul>${b.items.map((f) => `<li>${m(`${f.name}=${f.math}`)}</li>`).join("")}</ul>`);
      if (b.kind === "code") out.push(`<pre>${escapeHtml(b.text)}</pre>`);
      if (b.kind === "note") out.push(`<p class="answer">${escapeHtml(b.text)}</p>`);
    }
    return out.join("");
  });
  return `<h1>${escapeHtml(o.title)}</h1><div class="meta">${date()}${o.answers ? "" : " · Name: ______________________"}</div>${body.join("")}`;
}

/** One block as Markdown lines; n numbers a question. */
function mdBlock(b: Block, n: number, answers: boolean): string[] {
  const m = (t: string) => `$${latexOf(t)}$`;
  switch (b.kind) {
    case "question":
      return [`${n}. ${m(b.input)}${b.answer ? ` = ${m(b.answer)}` : b.error ? ` (${b.error})` : answers ? "" : "\n\n   Answer: ______________"}`];
    case "para":
      return [b.parts.map((p) => ("text" in p ? p.text : m(p.math) + (p.out ? ` = ${m(p.out)}` : ""))).join(""), ""];
    case "table":
      return [`| ${b.head.join(" | ")} |`, `|${b.head.map(() => " ---: |").join("")}`, ...b.rows.map((r) => `| ${r.join(" | ")} |`), ""];
    case "functions":
      return [...b.items.map((f) => `- ${m(`${f.name}=${f.math}`)}`), ""];
    case "code":
      return ["```", b.text, "```", ""];
    case "note":
      return [`_${b.text}_`, ""];
  }
}

const tidy = (lines: string[]) => lines.join("\n").replace(/\n{3,}/g, "\n\n");

export function toMarkdown(doc: CasDocument, o: Options): string {
  const out = [`# ${o.title}`, ""];
  for (const s of sections(doc, o)) {
    out.push(`## ${s.label}`, "");
    let n = 0;
    for (const b of s.blocks) out.push(...mdBlock(b, b.kind === "question" ? ++n : n, o.answers));
    out.push("");
  }
  return tidy(out);
}

/** A Jupyter notebook (nbformat 4.4, so cells need no ids): Markdown cells, with each Python page as a code cell that runs. */
export function toNotebook(doc: CasDocument, o: Options): string {
  const cells: object[] = [];
  const md = (lines: string[]) => cells.push({ cell_type: "markdown", metadata: {}, source: tidy(lines).trim() });
  md([`# ${o.title}`]);
  for (const s of sections(doc, o)) {
    let lines = [`## ${s.label}`, ""];
    let n = 0;
    for (const b of s.blocks) {
      if (b.kind === "code" && b.python) {
        md(lines);
        lines = [];
        cells.push({ cell_type: "code", metadata: {}, source: b.text, outputs: [], execution_count: null });
      } else lines.push(...mdBlock(b, b.kind === "question" ? ++n : n, o.answers));
    }
    if (lines.join("").trim()) md(lines);
  }
  const metadata = { kernelspec: { name: "python3", display_name: "Python 3", language: "python" }, language_info: { name: "python" } };
  return JSON.stringify({ nbformat: 4, nbformat_minor: 4, metadata, cells }, null, 1) + "\n";
}

const tex = (s: string) => s.replace(/[\\{}$&#%_^~]/g, (c) => ({ "\\": "\\textbackslash{}", "^": "\\^{}", "~": "\\~{}" })[c] ?? `\\${c}`);

export function toLatex(doc: CasDocument, o: Options): string {
  const m = (t: string) => `$${latexOf(t)}$`;
  const out = [
    "\\documentclass[11pt]{article}",
    "\\usepackage{amsmath,amssymb}",
    "\\usepackage[margin=2cm]{geometry}",
    `\\title{${tex(o.title)}}`,
    "\\date{\\today}",
    "\\begin{document}",
    "\\maketitle",
  ];
  for (const s of sections(doc, o)) {
    out.push(`\\section*{${tex(s.label)}}`);
    const qs = s.blocks.filter((b) => b.kind === "question");
    if (qs.length) {
      out.push("\\begin{enumerate}");
      for (const q of qs) out.push(`  \\item ${m(q.input)}${q.answer ? ` $=$ ${m(q.answer)}` : q.error ? ` (${tex(q.error)})` : o.answers ? "" : " \\\\[1.2em] \\rule{8cm}{0.4pt}"}`);
      out.push("\\end{enumerate}");
    }
    for (const b of s.blocks) {
      if (b.kind === "para") out.push(b.parts.map((p) => ("text" in p ? tex(p.text) : m(p.math) + (p.out ? ` $=$ ${m(p.out)}` : ""))).join(""), "");
      if (b.kind === "table") out.push(`\\begin{tabular}{${b.head.map(() => "r").join("|")}}`, `${b.head.map(tex).join(" & ")} \\\\ \\hline`, ...b.rows.map((r) => `${r.map(tex).join(" & ")} \\\\`), "\\end{tabular}", "");
      if (b.kind === "functions") out.push("\\begin{itemize}", ...b.items.map((f) => `  \\item ${m(`${f.name}=${f.math}`)}`), "\\end{itemize}");
      if (b.kind === "code") out.push("\\begin{verbatim}", b.text, "\\end{verbatim}");
      if (b.kind === "note") out.push(`\\emph{${tex(b.text)}}`, "");
    }
  }
  out.push("\\end{document}", "");
  return out.join("\n");
}
