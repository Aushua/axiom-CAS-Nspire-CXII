import { describe, expect, it } from "vitest";
import type { CalcMessage } from "./agent";
import { docCards, groups, moves, type Part } from "./steps";

let n = 0;
const tool = (name: string): Part => ({ type: `tool-${name}`, toolCallId: `${name}-${n++}`, state: "output-available", input: {}, output: "ok" }) as Part;
const think = (text = "hmm"): Part => ({ type: "reasoning", text, state: "done" }) as Part;
const say = (text: string): Part => ({ type: "text", text, state: "done" }) as Part;
const names = (parts: Part[]) => moves(groups(parts)).map((m) => m.items.map((it) => (it.kind === "part" ? (it.part.type === "reasoning" ? "think" : it.part.type.slice(5)) : it.kind)));

describe("moves", () => {
  it("starts a new move when the agent goes to another page after working", () => {
    expect(names([think(), tool("new_document"), tool("calculate"), tool("add_page"), tool("plot_function"), tool("set_window")])).toEqual([
      ["think", "new_document", "calculate"],
      ["add_page", "plot_function", "set_window"],
    ]);
  });

  it("keeps moves in a row together with the work after them", () => {
    expect(names([tool("new_document"), tool("add_page"), tool("plot_function")])).toEqual([["new_document", "add_page", "plot_function"]]);
  });

  it("is one move when the agent never goes anywhere", () => {
    expect(names([tool("get_state"), tool("calculate"), say("Next,"), tool("calculate")])).toEqual([["get_state", "calculate", "text", "calculate"]]);
  });

  it("counts what it said as work, so a page change after it starts a move", () => {
    expect(names([tool("new_document"), say("Now the graph."), tool("add_page"), tool("plot_function")])).toEqual([
      ["new_document", "text"],
      ["add_page", "plot_function"],
    ]);
  });
});

describe("docCards", () => {
  const reply = (id: string, ...parts: Part[]) => ({ id, role: "assistant", parts }) as CalcMessage;
  const ask = (id: string) => ({ id, role: "user", parts: [{ type: "text", text: "?" }] }) as CalcMessage;
  const doc = (name: string, input: object): Part => ({ ...tool(name), input }) as Part;
  const looking = new Set(["read_page", "look_at_screen"]);
  const at = (ms: CalcMessage[]) => docCards(ms, looking).cards.map((c) => `${c.at}:${c.name ?? c.doc}`);

  it("keeps a card with the reply that worked on it when the next reply doesn't", () => {
    const ms = [ask("u1"), reply("a1", doc("new_document", { name: "Turning points" }), tool("calculate")), ask("u2"), reply("a2", tool("read_page"), say("x = 1"))];
    expect(at(ms)).toEqual(["a1:Turning points"]);
  });
  it("moves it on when a later reply changes the same document", () => {
    const ms = [ask("u1"), reply("a1", doc("new_document", { name: "Turning points" }), tool("calculate")), ask("u2"), reply("a2", tool("plot_function"))];
    expect(at(ms)).toEqual(["a2:Turning points"]);
  });
  it("gives a new document its own card, leaving the first where it was", () => {
    const ms = [
      ask("u1"),
      reply("a1", doc("new_document", { name: "Turning points" }), tool("calculate")),
      ask("u2"),
      reply("a2", doc("open_document", { path: "Methods/SAC 2.tns" }), tool("calculate")),
    ];
    const { cards, current } = docCards(ms, looking);
    expect(cards.map((c) => `${c.at}:${c.name}`)).toEqual(["a1:Turning points", "a2:SAC 2"]);
    expect(current).toBe(cards[1]!.doc);
  });
  it("starts a new document's card only once the document is up", () => {
    const running = { ...doc("new_document", { name: "B" }), state: "input-available" } as Part;
    const failed = { ...doc("new_document", { name: "B" }), state: "output-error", errorText: "unsaved" } as Part;
    const first = [ask("u1"), reply("a1", doc("new_document", { name: "A" }), tool("calculate")), ask("u2")];
    expect(at([...first, reply("a2", running)])).toEqual(["a1:A"]);
    // The switch failed, so what follows works on A: its card moves on, and no card for B.
    expect(at([...first, reply("a2", failed, tool("calculate"))])).toEqual(["a2:A"]);
  });
  it("doesn't move it for a call that failed", () => {
    const failed = { ...tool("calculate"), state: "output-error", errorText: "bad" } as Part;
    const ms = [ask("u1"), reply("a1", doc("new_document", { name: "A" }), tool("calculate")), ask("u2"), reply("a2", failed)];
    expect(at(ms)).toEqual(["a1:A"]);
  });
});
