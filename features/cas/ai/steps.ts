// SPDX-License-Identifier: GPL-3.0-or-later
/** How an assistant turn's parts are laid out: grouped into steps and answer, and the steps cut into moves. */
import { getToolName, isToolUIPart } from "ai";
import type { CalcMessage } from "./agent";

export type Part = CalcMessage["parts"][number];
export type ToolPart = Extract<Part, { toolCallId: string }>;
export type Group = { kind: "steps"; parts: Part[] } | { kind: "text"; text: string; streaming: boolean } | { kind: "ask"; part: ToolPart };

/** An assistant turn's parts in order, with runs of thinking and tool steps grouped into one Trace, and its questions on their own. */
export function groups(parts: Part[]): Group[] {
  const out: Group[] = [];
  for (const p of parts) {
    if (isToolUIPart(p) && getToolName(p) === "ask_user") out.push({ kind: "ask", part: p });
    else if (p.type === "reasoning" || isToolUIPart(p)) {
      if (p.type === "reasoning" && !p.text.trim() && p.state !== "streaming") continue;
      const last = out.at(-1);
      if (last?.kind === "steps") last.parts.push(p);
      else out.push({ kind: "steps", parts: [p] });
    } else if (p.type === "text" && p.text.trim()) out.push({ kind: "text", text: p.text, streaming: p.state === "streaming" });
  }
  return out;
}

/** Tools that move the agent somewhere new (a document, a page): each starts a new move. */
export const MOVES = new Set(["new_document", "open_document", "add_page", "select_page", "navigate", "close_document"]);

export type StepItem = { key: string } & ({ kind: "part"; part: Part } | { kind: "text"; text: string; streaming: boolean } | { kind: "ask"; part: ToolPart });
export type Move = { key: string; items: StepItem[] };

const isMove = (it: StepItem) => it.kind === "part" && isToolUIPart(it.part) && MOVES.has(getToolName(it.part));

/** A turn's steps cut into moves: a move ends where the agent goes to another document or page, once it has done something where it was. */
export function moves(steps: Group[]): Move[] {
  const items: StepItem[] = steps.flatMap((g, i): StepItem[] =>
    g.kind === "steps"
      ? g.parts.map((p, j) => ({ kind: "part" as const, part: p, key: isToolUIPart(p) ? p.toolCallId : `${i}.${j}` }))
      : g.kind === "ask"
        ? [{ kind: "ask", part: g.part, key: g.part.toolCallId }]
        : [{ kind: "text", text: g.text, streaming: g.streaming, key: `${i}` }],
  );
  const out: Move[] = [];
  for (const it of items) {
    const last = out.at(-1);
    // Thinking, and moves in a row (start a document, add a page), belong with the work that follows them.
    const worked = last?.items.some((x) => x.kind !== "part" || (isToolUIPart(x.part) && !isMove(x)));
    if (!last || (isMove(it) && worked)) out.push({ key: it.key, items: [it] });
    else last.items.push(it);
  }
  return out;
}

/** A document the agent worked on in a chat, for AI mode's calculator cards. */
export type DocCard = {
  /** Which document: "open" for the one open when the chat began, otherwise the call that started or opened it. */
  doc: string;
  /** The reply its card goes under: the latest one that changed it. */
  at: string;
  /** Its name, when a call gave one (new_document's name, open_document's file). */
  name?: string;
};

/** Calls that put a different document on the calculator. */
const SWITCHES = new Set(["new_document", "open_document", "close_document"]);

/**
 * Where AI mode's calculator cards go: one per document the agent changed, under the latest reply that
 * changed it, so a card stays with its reply when the chat moves on (a question answered without touching
 * the calculator, another document), and moves on only when a later reply works on the same document again.
 * A change counts from when it runs (its input is in), so the card moves as the work starts; a call that
 * puts another document up counts once it has, since one that fails (unsaved changes, say) leaves the
 * calculator as it was; a failed call changed nothing. looking: the tools that only look. current: the document on the calculator now.
 */
export function docCards(messages: CalcMessage[], looking: Set<string>): { cards: DocCard[]; current: string } {
  let current = "open";
  const cards = new Map<string, DocCard>();
  const names = new Map<string, string>();
  for (const m of messages) {
    if (m.role !== "assistant") continue;
    for (const p of m.parts) {
      if (!isToolUIPart(p) || (p.state !== "input-available" && p.state !== "output-available")) continue;
      const name = getToolName(p);
      if (SWITCHES.has(name) && p.state !== "output-available") continue;
      const input = (p.input ?? {}) as { name?: unknown; path?: unknown };
      if (SWITCHES.has(name)) {
        // With the reply's id too: some services number calls afresh in each reply (call_0, call_1 …).
        current = `${m.id}/${p.toolCallId}`;
        const given = name === "new_document" ? input.name : name === "open_document" ? String(input.path ?? "").split("/").pop() : undefined;
        if (typeof given === "string" && given) names.set(current, given.replace(/\.tns$/i, ""));
        if (name === "close_document") continue;
      }
      if (looking.has(name)) continue;
      cards.delete(current);
      cards.set(current, { doc: current, at: m.id, name: names.get(current) });
    }
  }
  return { cards: [...cards.values()], current };
}
