// SPDX-License-Identifier: GPL-3.0-or-later
// Where a popover's panel lands: at a window's edge it opens inward, not off the screen.
import { describe, expect, it } from "vitest";
import { buildGeo } from "./popover";

const geo = (triggerLeft: number, triggerTop: number, align: "start" | "end" | "center") =>
  buildGeo(120, 32, 320, 300, "bottom", align, 8, 16, triggerLeft, triggerTop, 1600, 950);

describe("buildGeo", () => {
  it("keeps a panel at the right edge inside the window", () => {
    const g = geo(1400, 20, "end");
    expect(1400 + g.left + g.panel.x).toBeGreaterThanOrEqual(8);
    expect(1400 + g.left + g.panel.x + g.panel.w).toBeLessThanOrEqual(1600 - 8);
  });

  it("keeps a panel at the left edge inside the window", () => {
    // The Rail theme's header: a narrow column at the left, so an end-aligned panel would hang off.
    const g = geo(24, 380, "end");
    expect(24 + g.left + g.panel.x).toBeGreaterThanOrEqual(8);
    expect(24 + g.left + g.panel.x + g.panel.w).toBeLessThanOrEqual(1600 - 8);
  });

  it("keeps a panel inside the bottom of the window", () => {
    const g = geo(400, 900, "center");
    expect(900 + g.top + g.panel.y + g.panel.h).toBeLessThanOrEqual(950 - 8);
  });

  it("leaves a panel in place when it already fits", () => {
    const g = geo(700, 60, "start");
    expect(g.panel.x).toBe(0);
    expect(g.panel.y).toBe(40);
  });
});
