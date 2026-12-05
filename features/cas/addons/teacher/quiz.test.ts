// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { CODE, encodeReport, fingerprint, isMathsAnswer, LINK, migrateQuiz, optionText, quizLink, readQuizLink, readReport, type Quiz } from "./quiz";

const quiz: Quiz = {
  title: "Quadratics",
  live: true,
  limit: 20,
  lock: true,
  items: [
    { id: 1, kind: "answer", q: "Solve x² − 5x + 6 = 0.", a: "2,3", working: true },
    { id: 2, kind: "choice", q: "Which is a root?", options: ["1", "2", "4"], correct: 1 },
    { id: 3, kind: "bool", q: "3 is a root.", correct: 1 },
    { id: 4, kind: "work", q: "Show your working." },
  ],
};

describe("a quiz link", () => {
  it("reads back what was sent", () => {
    expect(readQuizLink(quizLink(quiz))).toEqual({ ...quiz, live: undefined });
  });

  it("is shorter than the quiz as JSON", () => {
    expect(quizLink(quiz).length).toBeLessThan(JSON.stringify(quiz).length);
  });

  it("is refused when damaged", () => {
    expect(readQuizLink(LINK + "not-base64")).toBeNull();
    expect(readQuizLink("#L=whatever")).toBeNull();
  });
});

describe("the fingerprint", () => {
  it("stays the same for the same questions and changes with them", () => {
    expect(fingerprint(quiz)).toBe(fingerprint({ ...quiz }));
    expect(fingerprint(quiz)).not.toBe(fingerprint({ ...quiz, items: [{ ...quiz.items[0]!, q: "Other" }] }));
  });

  it("ignores the settings, so a time limit can change after sending", () => {
    expect(fingerprint({ ...quiz, limit: undefined, lock: false, live: false })).toBe(fingerprint(quiz));
  });
});

describe("an answer code", () => {
  it("reads back the answers and the working", () => {
    const report = {
      fp: fingerprint(quiz),
      name: "Sam",
      answers: [
        { id: 1, v: "x=2 or x=3", work: [{ i: "solve(x^2-5x+6=0,x)", o: "x=2 or x=3" }, { i: "1.2 Lists", o: "A (x): 1, 2, 3", p: true as const }] },
        { id: 2, v: "1" },
        { id: 4, v: "3", work: [{ i: "2+1", o: "3" }] },
      ],
    };
    const back = readReport(encodeReport(report));
    expect(back).toEqual(report);
    expect(encodeReport(report).startsWith(CODE)).toBe(true);
  });

  it("is refused when damaged", () => {
    expect(readReport("A1.hello")).toBeNull();
    expect(readReport("nope")).toBeNull();
  });
});

describe("an old quiz", () => {
  it("becomes answer questions", () => {
    const old = migrateQuiz({ title: "Old", items: [{ id: 1, q: "2+2", a: "4" }] });
    expect(old.items[0]).toMatchObject({ id: 1, kind: "answer", q: "2+2", a: "4" });
  });
});

describe("option text", () => {
  it("names true and false, and a choice's option", () => {
    expect(optionText(quiz.items[2]!, 1)).toBe("False");
    expect(optionText(quiz.items[1]!, 2)).toBe("4");
    expect(optionText(quiz.items[1]!, 9)).toBe("—");
  });
});

describe("what the engine can mark", () => {
  it("takes maths, and leaves prose for the teacher", () => {
    for (const maths of ["4", "2,3", "x=2 or x=3", "2(x+1)", "1/2", "sin(x)"]) expect(isMathsAnswer(maths), maths).toBe(true);
    for (const prose of ["the answer is four", "because 2+2", "", "it depends"]) expect(isMathsAnswer(prose), prose).toBe(false);
  });
});
