// SPDX-License-Identifier: GPL-3.0-or-later
// Tests for running the assistant's tools.
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../../engine/evaluate";
import { newPage, type Page } from "../../state/document";
import { describeScreen, pageContent, runTool, type AgentHost, type AgentSnapshot } from "./tools";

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

describe("pageContent", () => {
  const corner = [
    { id: "O", kind: "point", x: 0, y: 0 },
    { id: "P", kind: "point", x: 3, y: 0 },
    { id: "Q", kind: "point", x: 0, y: 4 },
    { id: "s1", kind: "segment", a: "P", b: "Q" },
    { id: "m1", kind: "measure", what: "length", of: ["s1"] },
    { id: "m2", kind: "measure", what: "angle", of: ["P", "O", "Q"] },
  ] as const;
  const shown = (page: Page, key: "construction" | "objects", angle?: "rad" | "deg" | "grad", fix?: number) => {
    const c = pageContent({ title: "t", pages: [page], active: 0 }, 0, {}, { ...DEFAULT_SETTINGS, ...(angle ? { angle } : {}), ...(fix !== undefined ? { fix } : {}) });
    return [...(c[key] as { shown?: string }[]).flatMap((o) => o.shown ?? []), c.constructionUnits ?? c.units];
  };

  it("gives a graph's figure in u and its Graphing Angle, the document's unless the page has its own", () => {
    const graph = { ...newPage("graphs"), geo: { objects: [...corner], tool: null, sel: null } } as unknown as Extract<Page, { kind: "graphs" }>;
    expect(shown(graph, "construction", "rad")).toEqual(["5 u", "1.571 rad", "lengths in u, angles in radians"]);
    expect(shown(graph, "construction", "deg")).toEqual(["5 u", "90°", "lengths in u, angles in degrees"]);
    expect(shown({ ...graph, gsettings: { graphAngle: "Degree" } }, "construction", "rad")).toEqual(["5 u", "90°", "lengths in u, angles in degrees"]);
    expect(shown({ ...graph, gsettings: { graphAngle: "Auto" } }, "construction", "rad")[1]).toBe("1.571 rad");
  });

  it("gives a graph's to its Display Digits, and look_at_screen's words list it", () => {
    const graph = { ...newPage("graphs"), gsettings: { digits: "Fix 2", graphAngle: "Gradian" }, geo: { objects: [...corner], tool: null, sel: null } } as unknown as Page;
    expect(shown(graph, "construction", "rad")).toEqual(["5.00 u", "100.00 grad", "lengths in u, angles in gradians"]);
    const said = describeScreen({ view: "doc", doc: { title: "t", pages: [graph], active: 0 }, settings: { angle: "grad" }, geoValues: {}, highlights: [], variables: [], files: [] } as unknown as AgentSnapshot);
    expect(said).toContain("in gradian mode");
    expect(said).toMatch(/Drawn on the graph: .*"id":"s1","kind":"segment".*"shown":"5.00 u".*"shown":"100.00 grad"/);
  });

  it("takes Display Digits Auto as the document's", () => {
    const geo = { ...newPage("geometry"), gsettings: { digits: "Auto" }, objects: [...corner] } as unknown as Page;
    expect(shown(geo, "objects", "rad", 1).slice(0, 2)).toEqual(["5.0 cm", "90.0°"]);
  });

  it("gives a Geometry page's in cm and its own Geometry Angle", () => {
    const geo = { ...newPage("geometry"), objects: [...corner] } as unknown as Extract<Page, { kind: "geometry" }>;
    expect(shown(geo, "objects", "rad")).toEqual(["5 cm", "90°", expect.stringMatching(/^lengths in cm, angles in degrees;/)]);
    expect(shown({ ...geo, gsettings: { geoAngle: "Radian" } }, "objects", "deg")).toEqual(["5 cm", "1.571 rad", expect.stringMatching(/^lengths in cm, angles in radians/)]);
  });
});
