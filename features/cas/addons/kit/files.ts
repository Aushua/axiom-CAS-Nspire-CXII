// SPDX-License-Identifier: GPL-3.0-or-later
/** Saving and printing for add-ons: a file to the computer, or a page to the printer (and Save as PDF). */

/** The text as a file the browser downloads. */
export function saveFile(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A file name from a title: what's safe on every system. */
export const fileName = (title: string, ext: string) => `${title.replace(/[\\/:*?"<>|]+/g, "").trim() || "Axiom"}.${ext}`;

export const escapeHtml = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

/** Print styles: plain, black on white, with the maths in a serif face like the calculator's. */
const STYLE = `
  /* No page margin, so the browser prints no date, title, address or page number in one. The content's own margin is the body's padding. */
  @page { margin: 0; }
  body { font: 11pt/1.55 system-ui, sans-serif; color: #111; margin: 0; padding: 16mm 18mm; }
  h1 { font-size: 22pt; font-weight: 700; letter-spacing: -0.01em; margin: 0 0 2pt; }
  h2 { font-size: 13pt; margin: 18pt 0 6pt; border-bottom: 1px solid #ccc; padding-bottom: 2pt; break-after: avoid; }
  .meta { color: #333; font-size: 10pt; margin: 2pt 0 20pt; }
  .name { display: inline-block; width: 55%; border-bottom: 1px solid #888; height: 12pt; margin-left: 4pt; vertical-align: bottom; }
  math { font-family: "STIX Two Math", "Cambria Math", serif; font-size: 1.1em; }
  ol, ul { padding-left: 18pt; }
  li { margin: 6pt 0; break-inside: avoid; }
  ol.quiz { list-style-type: decimal; padding-left: 22pt; margin: 0; }
  ol.quiz > li { margin: 0 0 16pt; padding-left: 2pt; break-inside: avoid; }
  .q { font-size: 11.5pt; line-height: 1.45; }
  ol.opts { list-style-type: upper-alpha; margin: 4pt 0 0 22pt; padding-left: 18pt; }
  ol.opts li { margin: 2pt 0; }
  .answer { color: #555; font-size: 10pt; margin-top: 4pt; }
  .blank { display: block; border-bottom: 1px solid #999; height: 22pt; margin-top: 5pt; }
  table { border-collapse: collapse; margin: 6pt 0; }
  td, th { border: 1px solid #bbb; padding: 3pt 8pt; text-align: right; font-variant-numeric: tabular-nums; }
  th { background: #f2f2f2; }
  pre { font: 9.5pt/1.4 ui-monospace, monospace; background: #f6f6f6; padding: 8pt; white-space: pre-wrap; }
  .mark { width: 16pt; text-align: center; }
`;

/** The whole page a handout prints as. */
export const pageHtml = (title: string, body: string) =>
  `<!doctype html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;

/**
 * Prints an HTML page from a hidden frame: the browser's print dialog, which
 * also offers Save as PDF. Nothing is opened or sent anywhere.
 */
export function printHtml(title: string, body: string) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;opacity:0";
  frame.srcdoc = pageHtml(title, body);
  frame.onload = () => {
    frame.contentWindow?.focus();
    frame.contentWindow?.print();
    // The dialog blocks until it closes; then the frame goes.
    setTimeout(() => frame.remove(), 1000);
  };
  document.body.appendChild(frame);
}
