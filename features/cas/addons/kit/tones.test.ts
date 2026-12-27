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

  it("keeps its own text colours at 4.5:1 on everything they sit on", () => {
    const tone = LIGHT as Record<string, string>;
    for (const text of ["--foreground", "--muted-foreground", "--destructive"]) for (const on of ["--background", "--card", "--muted"]) expect(contrast(tone[text]!, tone[on]!), `${text} on ${on}`).toBeGreaterThanOrEqual(4.5);
  });
});
