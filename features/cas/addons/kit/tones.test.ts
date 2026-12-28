// SPDX-License-Identifier: GPL-3.0-or-later
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LIGHT } from "./panel";

const root = fileURLToPath(new URL("../../../../", import.meta.url));

/** WCAG's contrast of two hex colours. */
const contrast = (a: string, b: string) => {
  const lum = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};

/** A colour at this strength over another, as the browser paints it. */
const over = (top: string, alpha: number, under: string) =>
  `#${[1, 3, 5].map((i) => Math.round(parseInt(top.slice(i, i + 2), 16) * alpha + parseInt(under.slice(i, i + 2), 16) * (1 - alpha)).toString(16).padStart(2, "0")).join("")}`;

/** Every use of these colours in the panels and the components they're built from, with its strength: bg-white/[0.04] → 0.04. */
function strengths(prefix: string): Map<number, string> {
  const out = new Map<number, string>();
  for (const dir of ["features/cas/addons", "components"])
    for (const f of readdirSync(root + dir, { recursive: true, encoding: "utf8" }))
      if (f.endsWith(".tsx"))
        for (const [use, bare, percent] of readFileSync(`${root}${dir}/${f}`, "utf8").matchAll(new RegExp(`(?<![\\w:-])${prefix}/(?:\\[([\\d.]+)\\]|(\\d+))`, "g"))) out.set(bare ? Number(bare) : Number(percent) / 100, `${use} (${f})`);
  return out;
}

describe("a panel in a light theme", () => {
  it("has a deep shade for every tint the panels write in", () => {
    const css = readFileSync(`${root}src/index.css`, "utf8");
    const light = css.slice(css.indexOf('[data-tone="light"] {'));
    const deep = new Set([...light.slice(0, light.indexOf("}")).matchAll(/--color-([a-z]+-\d+): var\(--color-[a-z]+-800\)/g)].map((m) => m[1]));
    const missing = new Set<string>();
    for (const dir of ["features/cas/addons", "components"])
      for (const f of readdirSync(root + dir, { recursive: true, encoding: "utf8" }))
        if (f.endsWith(".tsx"))
          for (const [, tint, shade] of readFileSync(`${root}${dir}/${f}`, "utf8").matchAll(/text-((?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(\d+))/g))
            if (Number(shade) < 700 && !deep.has(tint)) missing.add(`${tint} (${f})`);
    expect([...missing]).toEqual([]);
  });

  describe("draws its faint lines and fills so they show", () => {
    const css = readFileSync(`${root}src/index.css`, "utf8");
    const light = css.slice(css.indexOf('[data-tone="light"] {\n  --color-white'));
    const [white, black] = ["white", "black"].map((c) => new RegExp(`--color-${c}: (#[0-9a-f]{6})`).exec(light)![1]!) as [string, string];
    const tone = LIGHT as Record<string, string>;
    const on = [tone["--background"]!, tone["--muted"]!];

    it("a wash and a hover", () => {
      expect(Math.min(strengths("bg-white").size, strengths("hover:bg-white").size)).toBeGreaterThan(3);
      for (const prefix of ["bg-white", "hover:bg-white"])
        for (const [alpha, use] of strengths(prefix)) for (const under of on) expect(contrast(over(white, alpha, under), under), `${use} on ${under}`).toBeGreaterThanOrEqual(alpha < 0.03 ? 1.02 : 1.05);
    });

    it("a hairline", () => {
      for (const under of on) expect(contrast(tone["--border"]!, under), `--border on ${under}`).toBeGreaterThanOrEqual(1.25);
      expect(light).toMatch(/\[class\^="border-white\/"\][^{]*\{\s*border-color: var\(--border\)/);
    });

    it("text on any of them", () => {
      for (const text of ["--foreground", "--muted-foreground"]) {
        for (const [alpha, use] of strengths("bg-white")) if (alpha <= 0.1) expect(contrast(tone[text]!, over(white, alpha, tone["--background"]!)), `${text} on ${use}`).toBeGreaterThanOrEqual(4.5);
        for (const [alpha, use] of strengths("bg-black")) if (alpha <= 0.3) expect(contrast(tone[text]!, over(black, alpha, tone["--background"]!)), `${text} on ${use}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  });

  it("keeps its own text colours at 4.5:1 on everything they sit on", () => {
    const tone = LIGHT as Record<string, string>;
    for (const text of ["--foreground", "--muted-foreground", "--destructive"]) for (const on of ["--background", "--card", "--muted"]) expect(contrast(tone[text]!, tone[on]!), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
  });
});
