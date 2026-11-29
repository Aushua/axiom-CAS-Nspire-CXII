// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from "vitest";

vi.mock("./sound", () => ({ cue: () => {} }));
const { splitMessage } = await import("./toast");

describe("splitMessage", () => {
  it("keeps a short message as the title", () => {
    expect(splitMessage("Saved notes.tns")).toEqual({ title: "Saved notes.tns" });
  });
  it("splits at the first clause", () => {
    expect(splitMessage("Couldn't save: the browser refused to write the file there")).toEqual({
      title: "Couldn't save",
      description: "the browser refused to write the file there",
    });
  });
  it("keeps the whole of an unsplittable message underneath", () => {
    const m = "Live keys, input() and Break need this page reloaded (it sets itself up on first visit)";
    const r = splitMessage(m);
    expect(r.description).toBe(m);
    expect(r.title.endsWith("…")).toBe(true);
  });
});
