// SPDX-License-Identifier: GPL-3.0-or-later
// VCE Forms: Alt+Enter (or Packs ▸ VCE Forms ▸ Choose Form…) offers what's on
// the entry line, or the last answer, in other forms. Each form is worked out
// first, and a form that fails or gives the same answer as plain Enter isn't
// offered. The one picked goes on the entry line as the command that gives
// it (factor(…), completeSquare(…) …) and is entered, so history shows how.
//
// To add a form, add a line to FORMS: make(expr, variable) returns the
// command, or nothing when it doesn't apply.

const FORMS = [
  { id: "propfrac", name: "Proper fraction", shape: "q(x) + r(x)/d(x)", make: (e) => `propFrac(${e})` },
  { id: "factor", name: "Factorised", shape: "a(x − p)(x − q)", make: (e) => `factor(${e})` },
  { id: "tp", name: "Turning point", shape: "a(x − h)² + k", make: (e, v) => v && `completeSquare(${e},${v})` },
  { id: "expand", name: "Expanded", shape: "ax² + bx + c", make: (e) => `expand(${e})` },
  { id: "comdenom", name: "Common denominator", shape: "n(x)/d(x)", make: (e) => `comDenom(${e})` },
  { id: "rect", name: "Rectangular", shape: "a + bi", make: (e) => `(${e})▶Rect` },
  { id: "polar", name: "Polar", shape: "r∠θ", make: (e) => `(${e})▶Polar` },
];

/** The letter the expression is in: x when it has one, else the first lone letter (not e or i). */
function variable(expr) {
  const letters = expr.match(/(?<![\w.])[a-zA-Zθ](?![\w(])/g) || [];
  if (letters.includes("x")) return "x";
  return letters.find((l) => l !== "e" && l !== "i") || null;
}

axiom.commands.handle("choose", async () => {
  let expr = (await axiom.entry.get()).trim();
  if (!expr) expr = ((await axiom.page.lastAnswer()) || "").trim();
  if (!expr) return axiom.ui.toast("Type something on the entry line first.");

  const plain = await axiom.cas.run(expr);
  if (!plain.ok) return axiom.ui.toast(plain.text, "error");

  const v = variable(expr);
  const seen = new Set([plain.text]);
  const offers = [];
  for (const f of FORMS) {
    const command = f.make(expr, v);
    if (!command) continue;
    const r = await axiom.cas.run(command);
    if (!r.ok || seen.has(r.text)) continue;
    seen.add(r.text);
    offers.push({ id: f.id, name: f.name, shape: f.shape, command, text: r.text });
  }
  if (!offers.length) return axiom.ui.toast("It's already in the only form this pack knows for it.");

  const remember = await axiom.settings.get("remember");
  const last = remember ? await axiom.storage.get("last") : null;
  const res = await axiom.ui.dialog({
    title: "Choose Form",
    body: [{ math: expr }],
    fields: [
      {
        type: "select",
        key: "form",
        label: "Form:",
        value: offers.some((o) => o.id === last) ? last : offers[0].id,
        options: offers.map((o) => ({ label: `${o.name} · ${o.shape}`, value: o.id, preview: o.text })),
      },
    ],
  });
  if (!res || res.button !== "OK") return;

  const pick = offers.find((o) => o.id === res.values.form) || offers[0];
  if (remember) await axiom.storage.set("last", pick.id);
  await axiom.entry.set(pick.command);
  await axiom.entry.evaluate();
});
