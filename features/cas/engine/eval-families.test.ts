// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * General solutions with a domain or a decimal, against answers checked on a
 * real CX II CAS (which writes some conditions twice, 2·n−1>0 and n≥1). They
 * need the engine:
 *
 *   AXIOM_BENCH=1 npx vitest run features/cas/engine/eval-families
 */
import { beforeAll, describe, expect, it } from "vitest";
import { print } from "../math/print";
import { DEFAULT_SETTINGS, evaluate, setupCommands, type Giac, type Settings } from "./evaluate";

const on = import.meta.env.MODE === "bench" || process.env.AXIOM_BENCH === "1";
let giac: Giac;

describe.skipIf(!on)("On the engine", () => {
  beforeAll(async () => {
    // @ts-expect-error a plain script, without types
    giac = (await (await import("../../../scripts/node-engine.ts")).nodeEngine()).giac;
  });

  const answer = async (line: string, settings: Settings = DEFAULT_SETTINGS) => {
    const r = await evaluate(line, giac, { settings });
    return r.ok ? print(r.output).replace(/\bn\d+/g, "n") : r.error;
  };

  it.each([
    ["solve(sin(x)=-1,x)|x>0", "x=2*n*π-π/2 and n≥1"],
    ["solve(sin(x)=0,x)|x>0", "x=n*π and n≥1"],
    ["solve(sin(x)=0,x)|x≥0", "x=n*π and n≥0"],
    ["solve(cos(x)=0,x)|x<0", "x=(2*n-1)*π/2 and n≤0"],
    ["solve(sin(x)=1/2,x)|x>0", "x=2*n*π+π/6 and n≥0 or x=2*n*π+5*π/6 and n≥0"],
    ["solve(tan(x)=1,x)|x>10", "x=n*π+π/4 and n≥3"],
    ["solve(sin(x)=0,x)|x>1000", "x=n*π and n≥319"],
    ["solve(sin(x)=0,x)|x≠0", "x=n*π and n≠0"],
    ["solve(sin(x)=0,x)|0≤x≤7", "x=0 or x=π or x=2*π"],
    ["solve(sin(x)=0,x)", "x=n*π"],
    ["solve(x^2=4,x)|x>0", "x=2"],
  ])("%s is %s", async (entry, want) => {
    expect(await answer(entry)).toBe(want);
  });

  it.each([
    ["solve(sin(x)=0.3,x)", "x=6.28319*n+0.304693 or x=6.28319*n+2.8369"],
    ["solve(sin(x)=0.3,x)|x>0", "x=6.28319*n+0.304693 and n≥0 or x=6.28319*n+2.8369 and n≥0"],
    ["solve(sin(x)=0.3,x)|0≤x≤3", "x=0.304693 or x=2.8369"],
    ["solve(x^2=0.3,x)", "x=-0.547723 or x=0.547723"],
  ])("%s, with a decimal, is %s", async (entry, want) => {
    expect(await answer(entry)).toBe(want);
  });

  it("reads a function of the student's own", async () => {
    await answer("Define k(t)=2.5*sin(0.5*t)+4");
    expect(await answer("solve(k(t)=5,t)")).toBe("t=12.5664*n+0.823034 or t=12.5664*n+5.46015");
    expect(await answer("solve(k(t)=5,t)|0≤t≤15")).toBe("t=0.823034 or t=5.46015 or t=13.3894");
  });

  it("gives every zero", async () => {
    expect(await answer("zeros(x*sin(x),x)|x≥0")).toBe("{piecewise(n*π,n≥0),0}");
    expect(await answer("zeros(sin(x),x)")).toBe("{n*π}");
    expect(await answer("zeros(sin(x),x)|x>0")).toBe("{piecewise(n*π,n≥1)}");
    expect(await answer("zeros(sin(x),x)|0≤x≤4")).toBe("{0,π}");
  });

  it("gives a family once in degrees", async () => {
    const deg: Settings = { ...DEFAULT_SETTINGS, angle: "deg" };
    for (const c of setupCommands(deg)) await giac(c);
    try {
      expect(await answer("solve(sin(x)=-1,x)", deg)).toBe("x=360*n-90");
      expect(await answer("solve(sin(x)=-1,x)|x>0", deg)).toBe("x=360*n-90 and n≥1");
    } finally {
      for (const c of setupCommands(DEFAULT_SETTINGS)) await giac(c);
    }
  });
});
