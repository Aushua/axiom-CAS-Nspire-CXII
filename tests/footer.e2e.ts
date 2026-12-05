// SPDX-License-Identifier: GPL-3.0-or-later
import { test, describe } from "@e2e-dev/web";
import { expect } from "e2e";

// The foot of the page (screen/footer.tsx): the way to the feedback board, a site of its own.
describe("footer", () => {
  test("links to the feedback board in a new tab", async ({ app, screen }) => {
    await app.open("/");
    const feedback = screen.getByRole("link", "Feedback (opens in a new tab)");

    await expect(feedback).toHaveAttribute("href", "https://feedback.useaxiom.app");
    await expect(feedback).toHaveAttribute("target", "_blank");
  });
});
