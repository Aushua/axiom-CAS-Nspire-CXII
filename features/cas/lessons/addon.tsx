// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lessons: a teacher records the keys once, split into captioned steps, and
 * a student plays them back a step at a time on their own calculator ("Show
 * me" presses them, slowly enough to follow), or presses them themselves.
 * Keys come from the shell as they're pressed (watchKeys: the keyboard, the
 * keypad, and menu clicks as the keys that do the same); playback presses
 * them through the AgentHost. A lesson travels as a #lesson= link
 * (lesson.ts) that opens it here; lessons stay in this browser.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, CircleDot, Clapperboard, ListPlus, Play, Square } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Card } from "@/components/motion/card";
import { CopyButton } from "@/components/motion/copy-button";
import { DeleteButton } from "@/components/motion/delete-button";
import { Input } from "@/components/motion/input";
import { cn } from "@/lib/utils";
import { pref, setPref } from "../state/persist";
import { cue } from "../sound";
import { toast } from "../toast";
import type { AddonProps } from "../addons/api";
import { AddonPanel, PanelHint } from "../addons/kit/panel";
import { addKey, chipOf, chips, LINK, lessonLink, newStep, readLessonLink, tidy, type Lesson } from "./lesson";

const TINT = "from-fuchsia-400 via-purple-500 to-indigo-600";
/** Between keys in Show me: slow enough to watch a menu open and an item get picked. */
const PACE = 320;
const PAGE_NAMES: Record<string, string> = {
  calculator: "Calculator",
  graphs: "Graphs",
  geometry: "Geometry",
  lists: "Lists & Spreadsheet",
  datastats: "Data & Statistics",
  notes: "Notes",
  python: "Python",
  program: "Program Editor",
};

type View = { kind: "list" } | { kind: "record"; lesson: Lesson } | { kind: "play"; lesson: Lesson; step: number };

const Chip = ({ text, on }: { text: string; on?: boolean }) => (
  <kbd className={cn("rounded-md border border-white/10 bg-white/[0.06] px-1.5 py-0.5 font-mono text-[13px] transition-colors", on && "border-fuchsia-300/60 bg-fuchsia-400/20")}>{text}</kbd>
);

export default function Lessons({ surface, setSurface, host, watchKeys }: AddonProps) {
  const [lessons, setLessons] = useState<Lesson[]>(() => pref<Lesson[]>("lessons", []));
  const [view, setView] = useState<View>({ kind: "list" });
  /** The keycap Show me is pressing, or null. */
  const [showing, setShowing] = useState<number | null>(null);
  /** Bumped to stop a Show me that's still pressing keys. */
  const run = useRef(0);

  const keep = (fn: (ls: Lesson[]) => Lesson[]) =>
    setLessons((ls) => {
      const next = fn(ls);
      // Saved outside the updater: StrictMode runs updaters twice.
      setTimeout(() => setPref("lessons", next));
      return next;
    });
  const go = (v: View) => {
    run.current++;
    setShowing(null);
    setView(v);
  };

  // Recording: each key pressed on the calculator joins the lesson's last step.
  const recording = view.kind === "record";
  useEffect(() => {
    if (!recording || !watchKeys) return;
    return watchKeys((k) => setView((v) => (v.kind === "record" ? { ...v, lesson: addKey(v.lesson, k) } : v)));
  }, [recording, watchKeys]);

  // A lesson link (#lesson=…) opens here: kept with the others and played from the start.
  useEffect(() => {
    const take = () => {
      if (!location.hash.startsWith(LINK)) return;
      const l = readLessonLink(location.hash);
      // Off the address bar, so a reload doesn't open it again.
      history.replaceState(null, "", location.pathname + location.search);
      if (!l) {
        toast.error("That lesson link couldn't be read. It may have been cut short when it was sent.");
        return;
      }
      keep((ls) => [l, ...ls.filter((x) => x.id !== l.id)]);
      go({ kind: "play", lesson: l, step: 0 });
      setSurface("panel");
      toast(`Opened the lesson “${l.title}”.`);
    };
    take();
    window.addEventListener("hashchange", take);
    return () => window.removeEventListener("hashchange", take);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const record = () => {
    const snap = host!().snapshot();
    cue("open");
    go({ kind: "record", lesson: { id: crypto.randomUUID(), title: "", start: snap.view === "doc" ? snap.doc.pages[snap.doc.active]?.kind : undefined, steps: [{ caption: "", keys: [] }] } });
  };
  const stop = (lesson: Lesson) => {
    const l = tidy(lesson);
    if (l.steps.length) {
      keep((ls) => [l, ...ls.filter((x) => x.id !== l.id)]);
      cue("success");
    }
    go({ kind: "list" });
  };
  const showMe = async (keys: Lesson["steps"][number]["keys"]) => {
    const me = ++run.current;
    const h = host!();
    const caps = chipOf(keys);
    for (const [i, k] of keys.entries()) {
      // Stopped: the student moved to another step or lesson.
      if (run.current !== me) return;
      setShowing(caps[i]!);
      h.key(k);
      await new Promise((r) => setTimeout(r, PACE));
    }
    if (run.current === me) setShowing(null);
  };

  const snap = view.kind === "play" && host ? host().snapshot() : null;
  const here = snap?.view === "doc" ? snap.doc.pages[snap.doc.active]?.kind : undefined;
  const subtitle = view.kind === "record" ? "Recording" : view.kind === "play" ? view.lesson.title : `${lessons.length} ${lessons.length === 1 ? "lesson" : "lessons"}`;

  return (
    <AddonPanel open={surface === "panel"} title="Lessons" subtitle={subtitle} icon={Clapperboard} tint={TINT} onClose={() => setSurface("off")}>
      <div className="grid grid-cols-1 gap-3 p-3">
        {view.kind === "list" && (
          <>
            <Button type="button" variant="primary" size="md" className="w-full rounded-full" onClick={record}>
              <CircleDot size={15} aria-hidden /> Record a lesson
            </Button>
            <PanelHint id="lessons-what" icon={Clapperboard}>
              Keys from the keyboard and keypad are recorded, and menu clicks as the keys that do the same. Other clicks, and typing in Python, Notes or the Program Editor, aren't.
            </PanelHint>
            {lessons.length === 0 && <p className="text-center text-sm text-muted-foreground">No lessons yet. Record one, or open a lesson link from your teacher.</p>}
            {lessons.map((l) => (
              <Card key={l.id} size="compact" className="gap-2 px-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{l.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {l.steps.length} {l.steps.length === 1 ? "step" : "steps"}
                      {l.start && PAGE_NAMES[l.start] ? ` · starts on ${PAGE_NAMES[l.start]}` : ""}
                    </p>
                  </div>
                  <Button type="button" variant="secondary" size="sm" className="rounded-full" onClick={() => go({ kind: "play", lesson: l, step: 0 })}>
                    <Play size={14} aria-hidden /> Play
                  </Button>
                </div>
                <div className="flex items-center gap-2">
                  <CopyButton
                    value={() => `${location.origin}${location.pathname}${lessonLink(l)}`}
                    showLabel
                    labels={{ copy: "Copy link", copied: "Copied" }}
                    onCopy={() => toast.success("Lesson link copied. Anyone with Lessons installed opens it.")}
                    className="gap-1.5 px-3"
                  />
                  <DeleteButton onDelete={() => keep((ls) => ls.filter((x) => x.id !== l.id))} labels={{ delete: "Delete" }} />
                </div>
              </Card>
            ))}
          </>
        )}

        {view.kind === "record" && (
          <>
            <Input label="Lesson title" placeholder="e.g. Solving a quadratic" value={view.lesson.title} onChange={(v) => setView({ ...view, lesson: { ...view.lesson, title: v } })} />
            <p className="flex items-center gap-2 text-sm text-rose-300" role="status">
              <span className="size-2 animate-pulse rounded-full bg-rose-400" aria-hidden /> Recording: use the calculator as you'd show it.
            </p>
            {view.lesson.steps.map((s, i) => (
              <Card key={i} size="compact" className="gap-2 px-3">
                <Input
                  label={`Step ${i + 1}`}
                  placeholder="What this step does"
                  value={s.caption}
                  onChange={(v) => setView({ ...view, lesson: { ...view.lesson, steps: view.lesson.steps.map((x, j) => (j === i ? { ...x, caption: v } : x)) } })}
                />
                <div className="flex min-h-7 flex-wrap gap-1">
                  {s.keys.length ? chips(s.keys).map((c, j) => <Chip key={j} text={c} />) : <span className="text-xs text-muted-foreground">Press keys on the calculator…</span>}
                </div>
              </Card>
            ))}
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="secondary" size="md" className="rounded-full" onClick={() => setView({ ...view, lesson: newStep(view.lesson) })}>
                <ListPlus size={15} aria-hidden /> New step
              </Button>
              <Button type="button" variant="primary" size="md" className="rounded-full" onClick={() => stop(view.lesson)}>
                <Square size={13} aria-hidden /> Stop
              </Button>
            </div>
          </>
        )}

        {view.kind === "play" && <Player view={view} showing={showing} onShow={showMe} onGo={go} pageKind={here} />}
      </div>
    </AddonPanel>
  );
}

function Player({
  view,
  showing,
  onShow,
  onGo,
  pageKind,
}: {
  view: Extract<View, { kind: "play" }>;
  showing: number | null;
  onShow: (keys: Lesson["steps"][number]["keys"]) => void;
  onGo: (v: View) => void;
  pageKind: string | undefined;
}) {
  const { lesson, step } = view;
  const s = lesson.steps[step]!;
  const last = step === lesson.steps.length - 1;
  const wrongPage = lesson.start && step === 0 && pageKind !== lesson.start && PAGE_NAMES[lesson.start];
  return (
    <>
      {wrongPage && <p className="rounded-xl bg-amber-400/10 px-3 py-2 text-xs leading-relaxed text-amber-200">This lesson starts on a {PAGE_NAMES[lesson.start!]} page. Open one first, so its keys do what they did.</p>}
      <Card size="compact" className="gap-3 px-4">
        <p className="text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase">
          Step {step + 1} of {lesson.steps.length}
        </p>
        {s.caption && <p className="text-base">{s.caption}</p>}
        <div className="flex flex-wrap gap-1.5" aria-label={`Keys: ${chips(s.keys).join(", ")}`}>
          {chips(s.keys).map((c, i) => (
            <Chip key={i} text={c} on={showing === i} />
          ))}
        </div>
        <Button type="button" variant="primary" size="md" className="w-full rounded-full" disabled={showing !== null} onClick={() => onShow(s.keys)}>
          <Play size={15} aria-hidden /> {showing !== null ? "Showing…" : "Show me"}
        </Button>
        <p className="text-xs text-muted-foreground">Or press the keys yourself on the calculator.</p>
      </Card>
      <div className="grid grid-cols-2 gap-2">
        <Button type="button" variant="secondary" size="md" className="rounded-full" onClick={() => onGo(step ? { ...view, step: step - 1 } : { kind: "list" })}>
          <ArrowLeft size={15} aria-hidden /> {step ? "Back" : "Lessons"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="rounded-full"
          onClick={() => {
            cue(last ? "success" : "navigate");
            onGo(last ? { kind: "list" } : { ...view, step: step + 1 });
          }}
        >
          {last ? "Finish" : "Next"} <ArrowRight size={15} aria-hidden />
        </Button>
      </div>
    </>
  );
}
