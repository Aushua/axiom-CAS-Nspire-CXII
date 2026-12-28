// SPDX-License-Identifier: GPL-3.0-or-later
// The engine handle's restart and replay, against a stand-in worker (no Giac).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { addDefinition, CasEngine, definedFunctions, definedNames, definitionsFor, givenNote } from "./client";
import { DEFAULT_SETTINGS } from "./evaluate";

/** A worker that answers each command with itself, and fails on any containing "bad". */
class FakeWorker {
  static all: FakeWorker[] = [];
  received: string[] = [];
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  dead = false;
  constructor() {
    FakeWorker.all.push(this);
    setTimeout(() => this.onmessage?.({ data: { type: "ready" } }), 0);
  }
  postMessage({ id, cmd }: { id: number; cmd: string }) {
    this.received.push(cmd);
    setTimeout(() => {
      if (this.dead) return;
      this.onmessage?.({ data: cmd.includes("bad") ? { id, error: "bad input" } : { id, out: cmd } });
    }, 0);
  }
  terminate() {
    this.dead = true;
  }
}

let real: unknown;
beforeEach(() => {
  real = (globalThis as { Worker?: unknown }).Worker;
  FakeWorker.all = [];
  (globalThis as { Worker?: unknown }).Worker = FakeWorker;
});
afterEach(() => {
  (globalThis as { Worker?: unknown }).Worker = real;
});

describe("CasEngine", () => {
  it("runs a command only after a restart has replayed the definitions", async () => {
    const e = new CasEngine(DEFAULT_SETTINGS);
    await e.giac("1");
    e.remember("a:=1");
    e.remember("b:=2");
    e.restart();
    expect(await e.giac("a+b")).toBe("a+b");
    const w = FakeWorker.all.at(-1)!;
    expect(w.received.slice(-3)).toEqual(["a:=1", "b:=2", "a+b"]);
    expect(e.status).toBe("ready");
  });

  it("runs a page's commands in its own angle, and the rest in the document's, whatever comes between", async () => {
    const e = new CasEngine(DEFAULT_SETTINGS);
    await e.giac("1");
    expect(e.giacIn("deg")).toBe(e.giacIn("deg"));
    expect(await Promise.all([e.giacIn("deg")("f(90)"), e.giac("sin(1)"), e.giacIn("rad")("f(1)"), e.giacIn("grad")("f(100)")])).toEqual(["f(90)", "sin(1)", "f(1)", "f(100)"]);
    // Which angle each ran in: 1 radians, 0 degrees, 2 gradians.
    let angle = "";
    const ran = FakeWorker.all.at(-1)!.received.flatMap((c) => {
      const set = /^angle_radian:=(\d)$/.exec(c);
      if (set) angle = set[1]!;
      return /\(/.test(c) && !set ? [`${c} ${angle}`] : [];
    });
    expect(ran.slice(-4).sort()).toEqual(["f(1) 1", "f(100) 2", "f(90) 0", "sin(1) 1"]);
    expect(angle).toBe("1");
  });

  it("has a new angle set before anything asked after it", async () => {
    const e = new CasEngine({ ...DEFAULT_SETTINGS, angle: "rad" });
    await e.giac("1");
    void e.applySettings({ ...DEFAULT_SETTINGS, angle: "deg" });
    await e.giacIn("deg")("f(90)");
    const { received } = FakeWorker.all.at(-1)!;
    expect(received.slice(0, received.indexOf("f(90)"))).toContain("angle_radian:=0");
  });

  it("drops a definition that fails on replay, rather than restarting forever", async () => {
    const e = new CasEngine(DEFAULT_SETTINGS);
    await e.giac("1");
    e.remember("a:=1");
    e.remember("bad:=2");
    e.remember("c:=3");
    e.restart();
    expect(await e.giac("a+c")).toBe("a+c");
    expect(e.saved).toEqual(["a:=1", "c:=3"]);
    const w = FakeWorker.all.at(-1)!;
    expect(w.received.slice(-3)).toEqual(["a:=1", "c:=3", "a+c"]);
    expect(FakeWorker.all.length).toBe(3); // the first, the restart, and one more without the bad definition
  });
});

describe("definedNames", () => {
  it("gives back a variable whose name Giac reserves, and leaves out the engine's own", () => {
    const names = definedNames(["len_:=5", "a:=1", "g12f1_(x):=x^2", "purge(a)"]);
    expect([...names]).toEqual(["len"]);
  });
});

describe("definedFunctions", () => {
  it("gives held parameters back as typed, in the parameters and the body", () => {
    expect(definedFunctions(["d(x_p_):=sin(x_p_*acos(-1)/180)+x_p_^2*acos(-1)/180"]).get("d")!.body).toBe("sin(x°)+x^2*acos(-1)/180");
    const fns = definedFunctions(["f(x_p_):=x_p_^2", "g(x_p_,y_p_):=x_p_*y_p_+a"]);
    expect(fns.get("f")).toEqual({ params: ["x"], body: "x^2" });
    expect(fns.get("g")).toEqual({ params: ["x", "y"], body: "x*y+a" });
  });
});

describe("givenNote", () => {
  const typed = (text: string, def: string) => [def, ...givenNote(text, [def])];
  it("keeps that a function was typed with a |, whose value its body has taken", () => {
    const q = typed("q(x):=x*k|k=2", "q(x_p_):=x_p_*2");
    expect(definedFunctions(q).get("q")).toEqual({ params: ["x"], body: "x*2", given: true });
    // Typed again without one, or taken away, it's gone.
    expect(definedFunctions([...q, ...typed("q(x):=x", "q(x_p_):=x_p_")]).get("q")).toEqual({ params: ["x"], body: "x" });
    expect(definedFunctions([...q, "purge(q)"]).size).toBe(0);
    expect([...definedNames(q)]).toEqual(["q"]);
  });
  it("is for the function typed, not one that calls it and was defined again", () => {
    expect(givenNote("q(x):=x*k|k=2", ["w(x_p_):=x_p_*2+1", "q(x_p_):=x_p_*2"])).toEqual(["given_q_:=1"]);
  });
  it("isn't made for a plain function, a variable or a | in a string", () => {
    expect(givenNote("f(x):=x^2", ["f(x_p_):=x_p_^2"])).toEqual([]);
    expect(givenNote("a:=k|k=2", ["a:=2"])).toEqual([]);
    expect(givenNote("a:=k|k=2:f(x):=x", ["a:=2", "f(x_p_):=x_p_"])).toEqual([]);
    expect(givenNote('g(x):="a|b"', ['g(x_p_):="a|b"'])).toEqual([]);
  });
});

describe("addDefinition", () => {
  const add = (defs: string[]) => defs.reduce(addDefinition, [] as string[]);
  it("drops a literal value a later literal value of the same name replaces", () => {
    expect(add(["w:=[]", "w:=[1]", "sqrw:=[]", "w:=[1]", "sqrw:=[1]"])).toEqual(["w:=[1]", "sqrw:=[1]"]);
    expect(add(["f(x):=x^2", "f:=3"])).toEqual(["f:=3"]);
  });
  it("keeps one that something replayed in between could have read", () => {
    expect(add(["a:=5", "b:=a+1", "a:=7"])).toEqual(["a:=5", "b:=a+1", "a:=7"]);
    expect(add(["a:=5", "a:=a+1"])).toEqual(["a:=5", "a:=a+1"]);
    expect(add(["a:=5", "a:=g()"])).toEqual(["a:=5", "a:=g()"]);
  });
  it("keeps one of each of a page's own working on its sequences", () => {
    expect(add(["g1SqR_(M_):=1", "a:=2", "g1SqRe_(M_):=1", "g2SqR_(M_):=1", "g1SqR_(M_):=3"])).toEqual(["a:=2", "g1SqRe_(M_):=1", "g2SqR_(M_):=1", "g1SqR_(M_):=3"]);
  });
});

describe("definitionsFor", () => {
  it("gives what a name's value rests on: its last definition and the items set since, none once purged", () => {
    const defs = ["xs:=[1,2]", "f(x):=x^2", "xs:=[3,4]", "xs[2]:=9", "xss:=1", "purge(f)"];
    expect(definitionsFor(defs, "xs")).toEqual(["xs:=[3,4]", "xs[2]:=9"]);
    expect(definitionsFor(defs, "f")).toEqual([]);
    expect(definitionsFor(defs, "y")).toEqual([]);
  });
});
