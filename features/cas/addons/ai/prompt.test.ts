// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT } from "./prompt";
import { docName, TOOLS } from "./tools";

describe("the system prompt", () => {
  it("names every tool, so a new tool isn't left for the model to guess at", () => {
    const missing = [...TOOLS.map((t) => t.name), "ask_user"].filter((n) => !new RegExp(`\\b${n}\\b`).test(SYSTEM_PROMPT));
    expect(missing).toEqual([]);
  });
});

describe("docName", () => {
  it("keeps a readable name, as Save As would take it", () => {
    expect(docName("  Turning points of x³ − 3x ")).toBe("Turning points of x³ − 3x");
    expect(docName("Binomial: P(X ≥ 4)?.tns")).toBe("Binomial P(X ≥ 4)");
    expect(docName("a/b\\c")).toBe("a b c");
    expect(docName("x".repeat(60))).toHaveLength(40);
    expect(docName("")).toBe("Untitled");
    expect(docName(undefined)).toBe("Untitled");
  });
});
