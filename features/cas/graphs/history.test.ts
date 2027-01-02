// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import type { GraphsPage } from "../state/document";
import { historyList, historyMenu, openFromHistory } from "./history";
import { openSurface } from "./graph-keys";

const page = { kind: "graphs", id: 1, window: {}, functions: [], surfaces: [{ n: 2, text: "x-y", row: [] }, { n: 1, text: "x+y", row: [] }], editing: null } as unknown as GraphsPage;

describe("History Menu", () => {
  it("lists only the entry line's kind, in order, starting on the one shown", () => {
    const p = openSurface(page, 2);
    expect(historyList(p).map((g) => g.label)).toEqual(["z1", "z2"]);
    expect(historyMenu(p).at).toBe(1);
  });

  it("puts the picked graph in the entry line", () => {
    expect(openFromHistory(openSurface(page, 2), 1).editing).toBe(1);
  });
});
