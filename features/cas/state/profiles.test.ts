// SPDX-License-Identifier: GPL-3.0-or-later
// Profiles: what one holds, which one is current, and what a saved list may contain.
import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, type Settings } from "../engine/evaluate";
import { captureProfile, loadProfiles, profileSummary, sameAsProfile, saveProfiles } from "./profiles";

const store = new Map<string, string>();
(globalThis as { window?: unknown }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
};
afterEach(() => store.clear());

const settings = (over: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...over });

describe("profiles", () => {
  it("captures the settings on screen and names it", () => {
    const p = captureProfile("  Maths Methods  ", settings({ angle: "deg" }), "paper", "Literata", "id1");
    expect(p).toEqual({ id: "id1", name: "Maths Methods", settings: settings({ angle: "deg" }), theme: "paper", mathFont: "Literata" });
    expect(captureProfile("   ", settings(), "studio", "Libertinus", "id2").name).toBe("Profile");
  });

  it("knows when the current settings are exactly a profile's, whatever the look", () => {
    const p = captureProfile("Methods", settings({ digits: 10 }), "paper", "Literata", "id1");
    expect(sameAsProfile(p, settings({ digits: 10 }))).toBe(true);
    expect(sameAsProfile(p, settings({ digits: 6 }))).toBe(false);
  });

  it("summarises what it applies", () => {
    const p = captureProfile("Methods", settings({ angle: "deg", digits: 10, complex: "polar", mode: "approx" }), "paper", "Literata", "id1");
    expect(profileSummary(p)).toBe("Degree · Float10 · Polar · Approximate");
  });

  it("keeps and reloads them, dropping anything malformed", () => {
    saveProfiles([
      captureProfile("Methods", settings(), "paper", "Literata", "id1"),
      { id: "", name: "Nameless", settings: settings(), theme: "paper", mathFont: "Literata" },
      { id: "id2", name: "  ", settings: settings(), theme: "paper", mathFont: "Literata" },
    ] as never);
    expect(loadProfiles().map((p) => p.name)).toEqual(["Methods"]);
  });

  it("fills in a look it doesn't know, and settings an older profile didn't have", () => {
    store.set("axiom.profiles", JSON.stringify([{ id: "id1", name: "Old", theme: "gone", mathFont: "Comic Sans" }]));
    const [p] = loadProfiles();
    expect(p).toMatchObject({ settings: DEFAULT_SETTINGS, theme: "studio", mathFont: "Libertinus" });
    expect(p?.settings).not.toBe(DEFAULT_SETTINGS);
  });

  it("is empty with nothing saved", () => {
    expect(loadProfiles()).toEqual([]);
    store.set("axiom.profiles", JSON.stringify({ id: "id1" }));
    expect(loadProfiles()).toEqual([]);
  });
});
