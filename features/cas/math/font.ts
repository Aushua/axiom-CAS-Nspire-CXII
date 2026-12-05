// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The faces the screen's maths can be set in, picked in Settings. Each stack
 * puts a text face first and its maths companion after it: the browser falls
 * back glyph by glyph, so ∫, √ and ≤ still come from the companion where the
 * text face has no glyph for them.
 *
 * Libertinus is the default. It was drawn for mathematics, its italic is a
 * true italic rather than a slanted roman (which is what the screen had
 * before: only the roman face was bundled), and its math companion shares its
 * metrics, so a line of maths keeps one rhythm. The rest are there for a
 * change: STIX Two (the old face), Source Serif and Literata, with STIX Two
 * Math filling in their symbols.
 */
export const MATH_FONTS = {
  Libertinus: "'Libertinus Serif', 'Libertinus Math', 'STIX Two Math', serif",
  "STIX Two": "'STIX Two Text Variable', 'STIX Two Math', Cambria, serif",
  "Source Serif": "'Source Serif 4 Variable', 'STIX Two Math', serif",
  Literata: "'Literata Variable', 'STIX Two Math', serif",
} as const;

export type MathFont = keyof typeof MATH_FONTS;
export const MATH_FONT_IDS = Object.keys(MATH_FONTS) as MathFont[];

/**
 * The faces themselves, by name: for reading a computed font-family (Notes'
 * Format Text) and for the screenshots, which carry the faces as data.
 */
export const MATH_FAMILIES = ["Libertinus Serif", "Libertinus Math", "STIX Two Text", "STIX Two Math", "Source Serif 4", "Literata"];

/** The stack in use: the screen reads it from --font-casmath, and the canvas and SVG that draw maths outside the DOM use it too. */
let stack: string = MATH_FONTS.Libertinus;
export const mathStack = () => stack;

/** Put the face on the page: the screen, the dialogs and the assistant all draw from --font-casmath. */
export function applyMathFont(id: MathFont) {
  stack = MATH_FONTS[id] ?? MATH_FONTS.Libertinus;
  document.documentElement.style.setProperty("--font-casmath", stack);
}
