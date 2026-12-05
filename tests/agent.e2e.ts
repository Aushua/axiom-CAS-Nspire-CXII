// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";
import { openCalculator } from "./helpers";

// The model drives Axiom the way a student would, from a goal in words; the
// deterministic check after it proves the result (and records the step for the
// replay cache). Needs LLM_BASE_URL and LLM_API_KEY (.env), so it is tagged
// apart from the product tests: `npx e2e run --exclude-tag agent`.
describe("agent", () => {
  test("calculates 12 × 8 when asked in words", { tags: ["agent"] }, async ({ app, agent, screen }) => {
    await openCalculator(app, screen);

    await agent.act("Calculate 12 times 8 on the keypad and press enter to evaluate it.");

    await expect(screen.getByRole("status")).toHaveText("12*8. Result: 96");
  });
});
