// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { newDocument, newPage, type CalculatorPage, type CasDocument, type HistoryEntry, type ListsPage, type NotesPage, type PythonPage } from "../../state/document";
import { chars } from "../../math/tree";
import { sections, toHtml, toLatex, toMarkdown, toNotebook } from "./build";

const entry = (inputText: string, outputText: string, error?: string): HistoryEntry =>
  ({ id: 1, input: chars(inputText), inputText, output: chars(outputText), outputText, ...(error ? { error } : {}) }) as HistoryEntry;

function doc(): CasDocument {
  const d = newDocument("calculator", "Homework 3");
  const calc = d.pages[0] as CalculatorPage;
  calc.history = [entry("solve(x^2=4,x)", "x=-2 or x=2"), entry("1/0", "", "Division by zero")];
  const notes = newPage("notes") as NotesPage;
  notes.paras = [["The area is ", { math: "π*2^2", out: "4*π" }, "."]];
  const lists = newPage("lists") as ListsPage;
  lists.cols = [{ name: "xs", cells: ["1", "2"] }, { name: "ys", formula: "xs^2", cells: ["", ""], values: ["1", "4"] }];
  d.pages.push(notes, lists, newPage("pyshell"));
  return d;
}

describe("worksheet export", () => {
  it("makes a section per printable page, in order", () => {
    const s = sections(doc(), { title: "t", answers: true, pages: [0, 1, 2, 3] });
    expect(s.map((x) => x.label)).toEqual(["1.1 Calculator", "1.2 Notes", "1.3 Lists & Spreadsheet"]);
    // A Graphs page with nothing graphed has nothing to show.
    const d = doc();
    d.pages.push(newPage("graphs"));
    expect(sections(d, { title: "t", answers: true, pages: [4] })).toEqual([]);
  });
  it("leaves answers, results and worked-out columns blank for a worksheet", () => {
    const o = { title: "Homework 3", answers: false, pages: [0, 1, 2] };
    const md = toMarkdown(doc(), o);
    expect(md).toContain("# Homework 3");
    expect(md).toContain("Answer: ______");
    expect(md).not.toContain("x=-2");
    expect(md).not.toContain("4\\cdot");
    expect(md).toContain("| 1 |  |");
    expect(toHtml(doc(), o)).toContain('class="blank"');
  });
  it("keeps answers and errors with them", () => {
    const o = { title: "Key", answers: true, pages: [0, 1, 2] };
    const md = toMarkdown(doc(), o);
    expect(md).toMatch(/1\. \$.+\$ = \$.+\$/);
    expect(md).toContain("(Division by zero)");
    expect(md).toContain("| 1 | 1 |");
    const tex = toLatex(doc(), o);
    expect(tex).toContain("\\begin{enumerate}");
    expect(tex).toContain("\\section*{1.1 Calculator}");
    expect(tex.trim().endsWith("\\end{document}")).toBe(true);
  });
  it("escapes what HTML and LaTeX treat as markup", () => {
    const d = doc();
    (d.pages[1] as NotesPage).paras = [["Cost: $5 & <b>50%</b>"]];
    const o = { title: "A & B", answers: true, pages: [1] };
    expect(toHtml(d, o)).toContain("Cost: $5 &amp; &lt;b&gt;50%&lt;/b&gt;");
    expect(toLatex(d, o)).toContain("Cost: \\$5 \\& <b>50\\%</b>");
  });
  it("makes a Jupyter notebook with Python pages as code cells", () => {
    const d = doc();
    const py = newPage("python") as PythonPage;
    py.source = "print(2+2)";
    d.pages.push(py);
    const nb = JSON.parse(toNotebook(d, { title: "Key", answers: true, pages: [0, 1, 4] }));
    expect(nb.nbformat).toBe(4);
    expect(nb.cells[0]).toMatchObject({ cell_type: "markdown", source: "# Key" });
    expect(nb.cells.find((c: { cell_type: string }) => c.cell_type === "code")).toMatchObject({ source: "print(2+2)", outputs: [], execution_count: null });
    expect(nb.cells[1].source).toMatch(/^## 1\.1 Calculator\n\n1\. \$.+\$ = \$.+\$/);
  });
});
