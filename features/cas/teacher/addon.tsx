// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Teacher Kit: write a quiz once (questions with their answers), then make
 * it a Notes document to hand out, print it with or without the answers,
 * and mark a student's answers against it. Marking uses the engine
 * (addons/kit/check.ts), so an equivalent answer is right. The quiz is kept
 * in this browser.
 */
import { useState } from "react";
import { motion } from "motion/react";
import { FilePlus2, Plus, Presentation, Printer } from "lucide-react";
import { AnimatedBadge } from "@/components/motion/animated-badge";
import { Button } from "@/components/motion/button/base";
import { StatefulButton, type ButtonState } from "@/components/motion/button/stateful";
import { Card } from "@/components/motion/card";
import { CopyButton } from "@/components/motion/copy-button";
import { DeleteButton } from "@/components/motion/delete-button";
import { Input } from "@/components/motion/input";
import { NumberTicker } from "@/components/motion/number-ticker";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { cn } from "@/lib/utils";
import { pref, setPref } from "../state/persist";
import { cue } from "../sound";
import { toast } from "../toast";
import type { AddonProps } from "../addons/api";
import { sameAnswer } from "../addons/kit/check";
import { escapeHtml, printHtml } from "../addons/kit/files";
import { LinearMath, mathmlOf } from "../addons/kit/math";
import { AddonPanel } from "../addons/kit/panel";

const TINT = "from-fuchsia-400 via-purple-500 to-indigo-600";
type Item = { id: number; q: string; a: string };
type Quiz = { title: string; items: Item[] };
type Result = { n: number; given: string; key: string; ok: boolean };

const START: Quiz = { title: "Quiz", items: [{ id: 1, q: "", a: "" }] };
/** A student's answers, one per line: "3. 2x+1", "Q3) 2x+1" and "2x+1" all work. */
export const answerLines = (text: string) => text.split("\n").map((l) => l.replace(/^\s*(?:q\s*)?\d+\s*[.):]\s*/i, "").trim());

export default function TeacherKit({ surface, setSurface, host }: AddonProps) {
  const [tab, setTab] = useState<"quiz" | "mark">("quiz");
  const [quiz, setQuizState] = useState<Quiz>(() => pref<Quiz>("teacher", START));
  const setQuiz = (q: Quiz) => {
    setQuizState(q);
    setPref("teacher", q);
  };
  const [making, setMaking] = useState<ButtonState>("idle");
  const [given, setGiven] = useState("");
  const [marking, setMarking] = useState<ButtonState>("idle");
  const [results, setResults] = useState<Result[] | null>(null);
  const items = quiz.items.filter((i) => i.q.trim() || i.a.trim());
  const edit = (id: number, change: Partial<Item>) => setQuiz({ ...quiz, items: quiz.items.map((i) => (i.id === id ? { ...i, ...change } : i)) });

  const print = (answers: boolean) => {
    cue("open");
    const list = items
      .map((i) => `<li>${escapeHtml(i.q)}${answers ? `<div class="answer">Answer: ${i.a ? mathmlOf(i.a) : "—"}</div>` : '<span class="blank"></span>'}</li>`)
      .join("");
    printHtml(`${quiz.title}${answers ? " (answers)" : ""}`, `<h1>${escapeHtml(quiz.title)}${answers ? " — answers" : ""}</h1><div class="meta">${answers ? "Answer key" : "Name: ______________________"}</div><ol>${list}</ol>`);
  };

  const makeDocument = async () => {
    const h = host!();
    const s = h.snapshot();
    if (s.view === "doc" && s.dirty && !s.scratch) {
      cue("error");
      toast(`Save or close “${s.doc.title}” first, so none of it is lost.`);
      return;
    }
    if (!items.length) return;
    cue("tap");
    setMaking("loading");
    try {
      await h.newDoc("notes", quiz.title.trim() || "Quiz");
      // The new page arrives on the next render.
      await new Promise((r) => setTimeout(r, 250));
      const paras = ["Name: ____________________", "", ...items.flatMap((i, n) => [`${n + 1}. ${i.q}`, "Answer: ", ""])];
      const err = await host!().writeNotes(paras, true);
      if (err) throw new Error(err);
      setMaking("success");
      toast.success(`“${quiz.title}” is open as a Notes document. Save it to keep it.`);
    } catch (e) {
      setMaking("error");
      toast.error(`The quiz document couldn't be made: ${(e as Error).message}`);
    }
    setTimeout(() => setMaking("idle"), 1600);
  };

  const mark = async () => {
    const h = host!();
    if (h.snapshot().engine !== "ready") {
      cue("error");
      toast("The calculator's engine is still starting. Try again in a moment.");
      return;
    }
    cue("tap");
    setMarking("loading");
    const lines = answerLines(given);
    const out: Result[] = [];
    for (const [n, i] of items.entries()) {
      const g = lines[n] ?? "";
      out.push({ n: n + 1, given: g, key: i.a, ok: Boolean(g && i.a) && (await sameAnswer(h.evaluate, g, i.a)) });
    }
    setResults(out);
    const score = out.filter((r) => r.ok).length;
    setMarking(score === out.length ? "success" : "idle");
    cue(score === out.length ? "success" : "count");
  };
  const score = results?.filter((r) => r.ok).length ?? 0;

  return (
    <AddonPanel open={surface === "panel"} title="Teacher Kit" subtitle="Make, print and mark a quiz" icon={Presentation} tint={TINT} onClose={() => setSurface("off")}>
      <div className="grid grid-cols-1 gap-3 p-3">
        <Tabs
          value={tab}
          onValueChange={(v) => {
            cue("select");
            setTab(v as "quiz" | "mark");
          }}
          variant="segment"
        >
          <TabsList>
            <TabsTrigger value="quiz">Quiz</TabsTrigger>
            <TabsTrigger value="mark">Mark</TabsTrigger>
          </TabsList>
        </Tabs>

        {tab === "quiz" ? (
          <>
            <Input label="Quiz title" value={quiz.title} onChange={(v) => setQuiz({ ...quiz, title: v })} data-cuelume-type />
            {quiz.items.map((i, n) => (
              <Card key={i.id} size="compact" variant="muted" className="gap-2 px-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">Question {n + 1}</span>
                  <DeleteButton
                    className="ml-auto"
                    labels={{ delete: `Remove question ${n + 1}`, confirm: "Remove it", deleted: "Removed" }}
                    onDelete={() => {
                      cue("close");
                      setTimeout(() => setQuiz({ ...quiz, items: quiz.items.filter((x) => x.id !== i.id) }), 900);
                    }}
                  />
                </div>
                <Input aria-label={`Question ${n + 1}`} placeholder="Solve x² − 5x + 6 = 0." value={i.q} onChange={(v) => edit(i.id, { q: v })} data-cuelume-type />
                <Input aria-label={`Answer to question ${n + 1}`} placeholder="Answer, e.g. 2, 3 or 2x+1" value={i.a} onChange={(v) => edit(i.id, { a: v })} data-cuelume-type spellCheck={false} />
                {i.a.trim() && (
                  <div aria-hidden className="overflow-x-auto px-1 text-base">
                    <LinearMath text={i.a} />
                  </div>
                )}
              </Card>
            ))}
            <Button
              variant="outline"
              size="sm"
              className="justify-self-start rounded-full"
              onClick={() => {
                cue("open", { emphasis: "subtle" });
                setQuiz({ ...quiz, items: [...quiz.items, { id: Math.max(0, ...quiz.items.map((x) => x.id)) + 1, q: "", a: "" }] });
              }}
            >
              <Plus size={15} aria-hidden /> Add question
            </Button>
            <div className="grid gap-2 border-t border-white/[0.06] pt-3">
              {!items.length && (
                <p className="text-xs leading-relaxed text-muted-foreground">Write a question and its answer first. The answer is what marking compares against, and any equivalent form counts.</p>
              )}
              <StatefulButton variant="primary" size="md" className="w-full rounded-full" state={making} loadingText="Making" successText="Opened" errorText="Try again" disabled={!items.length} onClick={() => void makeDocument()}>                <FilePlus2 size={16} aria-hidden /> Make quiz document
              </StatefulButton>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" size="sm" className="rounded-full" disabled={!items.length} onClick={() => print(false)}>
                  <Printer size={15} aria-hidden /> Print quiz
                </Button>
                <Button variant="secondary" size="sm" className="rounded-full" disabled={!items.length} onClick={() => print(true)}>
                  <Printer size={15} aria-hidden /> Answer key
                </Button>
              </div>
            </div>
          </>
        ) : (
          <>
            {items.length ? (
              <>
                <p className="text-sm text-muted-foreground">
                  Paste a student's answers, one per line in question order. Equivalent answers count: <span className="text-foreground">2(x+1)</span> matches <span className="text-foreground">2x+2</span>.
                </p>
                <label className="grid gap-1.5 text-sm font-medium">
                  Student's answers
                  <textarea
                    value={given}
                    onChange={(e) => {
                      setGiven(e.target.value);
                      setMarking("idle");
                    }}
                    data-cuelume-type
                    rows={Math.min(12, Math.max(4, items.length + 1))}
                    spellCheck={false}
                    placeholder={items.map((_, n) => `${n + 1}. …`).join("\n")}
                    className="rounded-xl border border-border bg-background px-3 py-2 font-mono text-sm font-normal outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
                  />
                </label>
                <StatefulButton variant="primary" size="md" className="w-full rounded-full" state={marking} loadingText="Marking" successText="Full marks" disabled={!given.trim()} onClick={() => void mark()}>
                  Mark answers
                </StatefulButton>
              </>
            ) : (
              <div className="grid justify-items-center gap-1.5 px-6 py-12 text-center">
                <span aria-hidden className="mb-1 grid size-11 place-items-center rounded-2xl bg-white/[0.05] text-muted-foreground">
                  <Presentation size={20} />
                </span>
                <p className="text-sm font-medium">No questions yet</p>
                <p className="max-w-[26ch] text-xs leading-relaxed text-muted-foreground">Write the quiz first; its answer key is what a student's answers are marked against.</p>
                <Button variant="secondary" size="sm" className="mt-2 rounded-full" onClick={() => (cue("select"), setTab("quiz"))}>
                  Write the quiz
                </Button>
              </div>
            )}
            {results && (
              <div className="grid gap-2" role="status">
                <Card size="compact" variant="muted" className={cn("flex-row items-baseline gap-1 px-4", score === results.length ? "text-emerald-300" : "text-amber-300")}>
                  <NumberTicker value={score} startOnView={false} className="text-2xl font-semibold tabular-nums" />
                  <span className="text-muted-foreground">/ {results.length} correct</span>
                  <CopyButton
                    className="ml-auto"
                    value={() => `${quiz.title}: ${score}/${results.length}\n` + results.map((r) => `${r.n}. ${r.given || "(blank)"} ${r.ok ? "✓" : `✗ (${r.key})`}`).join("\n")}
                    labels={{ copy: "Copy results" }}
                    onCopy={() => cue("success", { emphasis: "subtle" })}
                  />
                </Card>
                <ul className="grid gap-1">
                  {results.map((r) => (
                    <motion.li
                      key={r.n}
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(r.n, 8) * 0.04 }}
                      className={cn("flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm", r.ok ? "bg-emerald-500/[0.06]" : "bg-red-500/[0.06]")}
                    >
                      <span className="w-5 text-right text-muted-foreground tabular-nums">{r.n}.</span>
                      <div className="min-w-0 flex-1 overflow-x-auto">{r.given ? <LinearMath text={r.given} /> : <span className="text-muted-foreground">blank</span>}</div>
                      <AnimatedBadge size="sm" status={r.ok ? "success" : "danger"}>
                        {r.ok ? "Right" : "Wrong"}
                      </AnimatedBadge>
                    </motion.li>
                  ))}
                </ul>
                {/* What the wrong ones should have been, once, rather than on every row. */}
                {results.some((r) => !r.ok && r.key) && (
                  <Card size="compact" variant="muted" className="gap-1 px-4">
                    <p className="text-xs font-semibold tracking-[0.08em] text-muted-foreground uppercase">The answers</p>
                    <ul className="grid gap-1">
                      {results.filter((r) => !r.ok && r.key).map((r) => (
                        <li key={r.n} className="flex items-baseline gap-2 text-sm">
                          <span className="w-5 text-right text-muted-foreground tabular-nums">{r.n}.</span>
                          <div className="min-w-0 overflow-x-auto"><LinearMath text={r.key} /></div>
                        </li>
                      ))}
                    </ul>
                  </Card>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </AddonPanel>
  );
}
