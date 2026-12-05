// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it, vi } from "vitest";
import { checkDialog, comboOf, dialogToWizard, Extensions, normalizeCombo, reservedReason, withPacks } from "./extend";

const ev = (key: string, code: string, mods: Partial<Record<"ctrlKey" | "metaKey" | "altKey" | "shiftKey", boolean>> = {}) => ({
  key,
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
});

describe("key combinations", () => {
  it("writes them one way", () => {
    expect(normalizeCombo("shift+alt+f")).toBe("Alt+Shift+F");
    expect(normalizeCombo("Cmd+Enter")).toBe("Ctrl+Enter");
    expect(normalizeCombo("Option+up")).toBe("Alt+ArrowUp");
    expect(normalizeCombo("Alt+F2")).toBe("Alt+F2");
    expect(normalizeCombo("Alt")).toBeNull();
    expect(normalizeCombo("Alt+F+G")).toBeNull();
    expect(normalizeCombo("Alt+banana")).toBeNull();
  });
  it("reads a key press by its physical key, so Option+S on a Mac is Alt+S", () => {
    expect(comboOf(ev("ß", "KeyS", { altKey: true }))).toBe("Alt+S");
    expect(comboOf(ev("Enter", "Enter", { altKey: true }))).toBe("Alt+Enter");
    expect(comboOf(ev("k", "KeyK", { metaKey: true, shiftKey: true }))).toBe("Ctrl+Shift+K");
    expect(comboOf(ev("Alt", "AltLeft", { altKey: true }))).toBeNull();
  });
  it("keeps the handheld's, Axiom's and the browser's own", () => {
    expect(reservedReason("Ctrl+Enter")).toMatch(/Axiom/);
    expect(reservedReason("Ctrl+Shift+K")).toMatch(/Axiom/);
    expect(reservedReason("Ctrl+W")).toMatch(/browser/);
    expect(reservedReason("Shift+F10")).toBeTruthy();
    expect(reservedReason("F")).toMatch(/add Alt or Ctrl/);
    expect(reservedReason("Shift+F")).toMatch(/add Alt or Ctrl/);
    expect(reservedReason("nonsense+")).toMatch(/isn't a key combination/);
  });
  it("leaves the rest free", () => {
    expect(reservedReason("Alt+Enter")).toBeNull();
    expect(reservedReason("Alt+Shift+F")).toBeNull();
    expect(reservedReason("Ctrl+E")).toBeNull();
    expect(reservedReason("F2")).toBeNull();
  });
});

describe("the registry", () => {
  const pack = (name: string, keys: string, run = () => {}) => ({
    name,
    commands: [{ id: "go", label: `${name} go`, menu: true, run }],
    keybinds: [{ keys, command: "go" }],
  });

  it("gives a combination to the first pack that asks, and tells the second why not", () => {
    const x = new Extensions();
    expect(x.set("a", pack("A", "Alt+G"))).toEqual([]);
    const conflicts = x.set("b", pack("B", "alt+g"));
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0]!.reason).toMatch(/A has it/);
    expect(x.keyed("Alt+G")?.owner).toBe("a");
    x.clear("a");
    expect(x.keyed("Alt+G")?.owner).toBe("b");
  });

  it("leaves a key to the page when its command isn't for that page", () => {
    const x = new Extensions();
    x.set("a", { name: "A", commands: [{ id: "go", label: "Go", apps: ["calculator"], run: () => {} }], keybinds: [{ keys: "Alt+Enter", command: "go" }] });
    expect(x.keyed("Alt+Enter", "calculator")?.command).toBe("go");
    expect(x.keyed("Alt+Enter", "graphs")).toBeUndefined();
    expect(x.keyed("Alt+Enter", null)).toBeUndefined();
  });

  it("refuses a reserved combination and one for a command that isn't there", () => {
    const x = new Extensions();
    expect(x.set("a", pack("A", "Ctrl+S"))[0]!.reason).toMatch(/Axiom/);
    expect(x.set("b", { name: "B", commands: [], keybinds: [{ keys: "Alt+Q", command: "nope" }] })[0]!.reason).toMatch(/no command/);
  });

  it("runs a command by owner and id, and lists the combinations for Settings", () => {
    const x = new Extensions();
    const run = vi.fn();
    x.set("o/r#p", pack("P", "Alt+Shift+F", run));
    x.run("o/r#p:go");
    expect(run).toHaveBeenCalledOnce();
    expect(x.shortcuts()).toEqual([[["Alt", "Shift", "F"], "P go (P)"]]);
  });

  it("puts the Packs submenu after the handheld's last item, only where a pack offers something", () => {
    const x = new Extensions();
    const base = [{ label: "Actions" }, { label: "Number" }];
    expect(withPacks(base, x.menu("calculator"))).toEqual(base);
    x.set("a", { name: "A", commands: [{ id: "c", label: "Only graphs", menu: true, apps: ["graphs"], run: () => {} }], keybinds: [] });
    expect(x.menu("calculator")).toBeNull();
    const menu = withPacks(base, x.menu("graphs"));
    expect(menu.slice(0, 2)).toEqual(base);
    expect(menu[2]).toMatchObject({ label: "Packs", items: [{ label: "A", items: [{ label: "Only graphs", action: { kind: "app", id: "pack:a:c" } }] }] });
  });

  it("offers palette-only commands to the palette", () => {
    const x = new Extensions();
    x.set("a", { name: "A", commands: [{ id: "p", label: "Palette one", palette: true, run: () => {} }, { id: "m", label: "Menu one", menu: true, palette: true, run: () => {} }], keybinds: [] });
    expect(x.palette("calculator").map((c) => c.label)).toEqual(["Palette one"]);
  });

  it("tells listeners about events, and one failing doesn't stop the rest", () => {
    const x = new Extensions();
    const seen = vi.fn();
    vi.spyOn(console, "warn").mockImplementation(() => {});
    x.on("evaluated", () => {
      throw new Error("pack bug");
    });
    const off = x.on("evaluated", seen);
    x.emit("evaluated", { input: "1+1", output: "2" });
    expect(seen).toHaveBeenCalledWith({ input: "1+1", output: "2" });
    off();
    x.emit("evaluated", { input: "1+1", output: "2" });
    expect(seen).toHaveBeenCalledOnce();
  });
});

describe("dialogs", () => {
  it("checks a pack's spec and says what's wrong", () => {
    expect(checkDialog({ title: "Hi" })).toBeNull();
    expect(checkDialog({})).toMatch(/title/);
    expect(checkDialog({ title: "x", fields: [{ key: "a", label: "A", type: "select", options: [] }] })).toMatch(/options/);
    expect(checkDialog({ title: "x", fields: [{ key: "a", label: "A", type: "slider" }] })).toMatch(/no field type/);
    expect(checkDialog({ title: "x", buttons: [] })).toMatch(/buttons/);
  });

  it("becomes a wizard and answers with typed values by key, once", () => {
    const done = vi.fn();
    const w = dialogToWizard(
      {
        title: "Choose Form",
        body: ["Pick one", { math: "x^2+5x+6" }],
        fields: [
          { type: "select", key: "form", label: "Form:", options: [{ label: "Factorised", value: "f", preview: "(x+2)*(x+3)" }, "Expanded"], value: "f" },
          { type: "number", key: "n", label: "n:" },
          { type: "checkbox", key: "keep", label: "Remember", value: true },
          { key: "note", label: "Note:", placeholder: "optional" },
        ],
        buttons: ["Apply", "Cancel"],
      },
      done,
    );
    expect(w.blocks).toEqual([{ text: "Pick one" }, { math: "x^2+5x+6" }]);
    expect(w.fields[0]).toMatchObject({ options: ["Factorised", "Expanded"], value: "Factorised", previews: ["(x+2)*(x+3)", ""] });
    expect(w.fields[2]).toMatchObject({ check: true, value: "Yes" });
    expect(w.fields[3]).toMatchObject({ hint: "optional" });
    w.resolve!({ button: 0, values: ["Expanded", "−3", "No", "hi"] });
    w.resolve!(null);
    expect(done).toHaveBeenCalledOnce();
    expect(done).toHaveBeenCalledWith({ button: "Apply", values: { form: "Expanded", n: -3, keep: false, note: "hi" } });
  });

  it("answers null when it's cancelled", () => {
    const done = vi.fn();
    dialogToWizard({ title: "x" }, done).resolve!(null);
    expect(done).toHaveBeenCalledWith(null);
  });
});
