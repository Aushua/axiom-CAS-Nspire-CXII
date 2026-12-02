// SPDX-License-Identifier: GPL-3.0-or-later
// Tests for running the assistant's tools.
import { describe, expect, it } from "vitest";
import { runTool, type AgentHost } from "./tools";

describe("runTool", () => {
  it("runs tools called at once one after another, in order", async () => {
    const log: string[] = [];
    // evaluate's host call takes longer for the first expression: run together, it would finish last.
    const host = {
      evaluate: async (expr: string) => {
        log.push(`start ${expr}`);
        await new Promise((r) => setTimeout(r, expr === "slow" ? 30 : 1));
        log.push(`end ${expr}`);
        return { ok: true, text: expr };
      },
    } as unknown as AgentHost;
    await Promise.all([runTool("evaluate", { expression: "slow" }, host), runTool("evaluate", { expression: "fast" }, host)]);
    expect(log).toEqual(["start slow", "end slow", "start fast", "end fast"]);
  });
});
