// SPDX-License-Identifier: GPL-3.0-or-later
import type { App, Screen } from "e2e";

/** A new Calculator document, as the Home screen makes one: page 1.1, empty entry. */
export async function openCalculator(app: App, screen: Screen) {
  await app.open("/");
  await screen.getByRole("button", "New Calculator document").tap();
  await screen.getByRole("group", "Keypad").getByRole("button", "2").waitFor();
}

/** A new Graphs document, with its empty f1 entry and graph. */
export async function openGraphs(app: App, screen: Screen) {
  await app.open("/");
  await screen.getByRole("button", "New Graphs document").tap();
  await screen.getByRole("img", /^Graph of no functions/).waitFor();
}
