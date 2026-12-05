// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { FOLD_MS, foldEvent } from "./writes";

const last = { id: 7, actor: "a", kind: "status", old: "open", created: 0 };
const toStarted = { kind: "status" as const, old: "planned", new: "started" };

describe("a post's history", () => {
  it("folds a quick second change of the same thing by the same person into the first", () => {
    expect(foldEvent(last, "a", toStarted, FOLD_MS)).toEqual({ op: "update", id: 7 });
    expect(foldEvent({ ...last, kind: "body", old: null }, "a", { kind: "body", old: null, new: null }, 1000)).toEqual({ op: "update", id: 7 });
  });
  it("drops the entry when the change lands back where it started", () => {
    expect(foldEvent(last, "a", { kind: "status", old: "planned", new: "open" }, 1000)).toEqual({ op: "delete", id: 7 });
  });
  it("adds a new entry for someone else, another field, or later", () => {
    expect(foldEvent(undefined, "a", toStarted, 0)).toEqual({ op: "insert" });
    expect(foldEvent(last, "axiom", toStarted, 1000)).toEqual({ op: "insert" });
    expect(foldEvent({ ...last, kind: "title" }, "a", toStarted, 1000)).toEqual({ op: "insert" });
    expect(foldEvent(last, "a", toStarted, FOLD_MS + 1)).toEqual({ op: "insert" });
  });
});
