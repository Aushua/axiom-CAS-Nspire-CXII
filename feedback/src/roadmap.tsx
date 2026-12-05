// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The roadmap: Planned, In progress and Completed, built from the requests'
 * statuses, so a request moves here when Axiom marks it. Signed in as Axiom,
 * cards drag between and within columns (a drop sets the status and the
 * place), the keyboard does the same with Alt and the arrows, and each column
 * can take a new item straight away.
 */
import { useEffect, useMemo, useState, type DragEvent, type FormEvent, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { CircleCheck, GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Loader } from "@/components/motion/loader";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { column, posBetween } from "../shared/rank";
import { LIMITS, ROADMAP, STATUS_LABEL, type PostSummary, type Status } from "../shared/types";
import { api } from "./api";
import { navigate } from "./router";
import { Ago, CARD, Empty, FIELD, STATUS_STYLE } from "./ui";

const COMPLETED_SHOWN = 10;
const SPRING = { type: "spring", mass: 0.8, stiffness: 320, damping: 28 } as const;

export function Roadmap({ admin }: { admin: boolean }) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [over, setOver] = useState<{ status: Status; index: number } | null>(null);
  const [said, setSaid] = useState("");
  const [allDone, setAllDone] = useState(false);

  const load = () => api.posts().then(setPosts, (e: Error) => setError(e.message));
  useEffect(() => void load(), []);
  const columns = useMemo(() => ROADMAP.map((s) => ({ status: s, cards: column(posts ?? [], s) })), [posts]);

  /** Puts a card at `index` in a column (an index among the column's cards as they are now, the card itself included). */
  const move = async (id: number, status: Status, index: number) => {
    const list = column(posts ?? [], status);
    const from = list.findIndex((p) => p.id === id);
    const at = from >= 0 && from < index ? index - 1 : index;
    if (from >= 0 && at === from) return;
    const rest = list.filter((p) => p.id !== id);
    const pos = posBetween(rest[at - 1]?.pos, rest[at]?.pos);
    const card = posts!.find((p) => p.id === id)!;
    const statusAt = card.status === status ? card.statusAt : Date.now();
    setPosts((ps) => ps && ps.map((p) => (p.id === id ? { ...p, status, pos, statusAt } : p)));
    setSaid(`${card.title}: ${STATUS_LABEL[status]}, position ${at + 1} of ${rest.length + 1}.`);
    // The card may have changed columns, so its element is new: give it the focus back.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-card="${id}"]`)?.focus());
    try {
      await api.update(id, { status, pos });
    } catch (e) {
      toast.error((e as Error).message);
      void load();
    }
  };

  const dragOver = (status: Status) => (e: DragEvent<HTMLOListElement>) => {
    if (dragging === null) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    const cards = [...e.currentTarget.querySelectorAll("[data-card]")];
    const index = cards.findIndex((el) => {
      const r = el.getBoundingClientRect();
      return e.clientY < r.top + r.height / 2;
    });
    const next = { status, index: index < 0 ? cards.length : index };
    if (over?.status !== next.status || over.index !== next.index) setOver(next);
  };

  const drop = (e: DragEvent) => {
    e.preventDefault();
    if (dragging !== null && over) void move(dragging, over.status, over.index);
    setDragging(null);
    setOver(null);
  };

  // Alt+↑/↓ moves a card within its column, Alt+←/→ to the top of the next column over.
  const keys = (p: PostSummary) => (e: KeyboardEvent) => {
    if (!admin || !e.altKey) return;
    const col = ROADMAP.indexOf(p.status);
    const list = column(posts ?? [], p.status);
    const from = list.findIndex((x) => x.id === p.id);
    const moves: Record<string, () => void> = {
      ArrowUp: () => from > 0 && move(p.id, p.status, from - 1),
      ArrowDown: () => from < list.length - 1 && move(p.id, p.status, from + 2),
      ArrowLeft: () => col > 0 && move(p.id, ROADMAP[col - 1]!, 0),
      ArrowRight: () => col < ROADMAP.length - 1 && move(p.id, ROADMAP[col + 1]!, 0),
    };
    if (moves[e.key]) {
      e.preventDefault();
      moves[e.key]!();
    }
  };

  if (error) return <Empty icon={CircleCheck} title="The roadmap didn't load">{error}</Empty>;
  if (!posts)
    return (
      <div className="grid place-items-center py-24">
        <Loader size={24} label="Loading the roadmap" />
      </div>
    );

  return (
    <div>
      <h1 className="sr-only">Roadmap</h1>
      {admin && <p className="mb-6 text-[13px] text-neutral-400">Drag cards between columns, or focus one and press Alt with the arrow keys. A card's column is its status.</p>}
      <p role="status" className="sr-only">
        {said}
      </p>
      <div className="grid gap-6 md:grid-cols-3">
        {columns.map(({ status, cards }) => {
          const { icon: Icon, className: tone } = STATUS_STYLE[status];
          const shown = status === "completed" && !allDone ? cards.slice(0, COMPLETED_SHOWN) : cards;
          const target = over?.status === status;
          return (
            <section key={status} aria-labelledby={`col-${status}`} className="flex min-w-0 flex-col">
              <h2 id={`col-${status}`} className="flex items-center gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full py-1 pr-3 pl-2 text-[13px] font-semibold", tone)}>
                  <Icon size={14} aria-hidden />
                  {STATUS_LABEL[status]}
                </span>
                <span className="text-[13px] tabular-nums text-neutral-400">{cards.length}</span>
              </h2>
              <ol
                onDragOver={dragOver(status)}
                onDrop={drop}
                className={cn("mt-4 grid min-h-24 content-start gap-3 rounded-xl transition-colors", admin && dragging !== null && "outline-1 outline-white/10 outline-dashed", target && "bg-white/[0.02]")}
              >
                {shown.map((p, i) => (
                  <motion.li key={p.id} layout transition={SPRING} className="relative">
                    {target && over.index === i && <DropLine />}
                    <RoadmapCard post={p} admin={admin} dragging={dragging === p.id} onDragStart={() => setDragging(p.id)} onDragEnd={() => (setDragging(null), setOver(null))} onKeyDown={keys(p)} />
                  </motion.li>
                ))}
                {target && over.index >= shown.length && (
                  <li className="relative h-0">
                    <DropLine />
                  </li>
                )}
                {cards.length === 0 && dragging === null && <li className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-[13px] text-neutral-400">Nothing here yet</li>}
              </ol>
              {status === "completed" && cards.length > COMPLETED_SHOWN && (
                <Button variant="ghost" size="sm" className="mt-3 self-center" onClick={() => setAllDone((v) => !v)}>
                  {allDone ? "Show fewer" : `Show ${cards.length - COMPLETED_SHOWN} more`}
                </Button>
              )}
              {admin && <AddItem status={status} onAdded={load} />}
            </section>
          );
        })}
      </div>
    </div>
  );
}

const DropLine = () => <span aria-hidden className="absolute inset-x-0 -top-2 h-0.5 rounded-full bg-focus" />;

function RoadmapCard({
  post: p,
  admin,
  dragging,
  onDragStart,
  onDragEnd,
  onKeyDown,
}: {
  post: PostSummary;
  admin: boolean;
  dragging: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onKeyDown: (e: KeyboardEvent) => void;
}) {
  return (
    <a
      href={`/posts/${p.id}`}
      onClick={navigate(`/posts/${p.id}`)}
      data-card={p.id}
      draggable={admin}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", String(p.id));
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      onKeyDown={onKeyDown}
      aria-keyshortcuts={admin ? "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight" : undefined}
      className={cn(
        CARD,
        "group flex gap-2 p-4 transition-[border-color,opacity] hover:border-white/20 focus-visible:outline-2 focus-visible:outline-focus active:opacity-90",
        admin && "cursor-grab active:cursor-grabbing",
        dragging && "opacity-40",
      )}
    >
      {admin && <GripVertical size={16} aria-hidden className="mt-0.5 -ml-1 shrink-0 text-neutral-600 group-hover:text-neutral-400" />}
      <span className="min-w-0">
        <span className="block text-[15px] leading-snug font-semibold text-pretty break-words text-neutral-100">{p.title}</span>
        <span className="mt-1.5 flex items-center gap-1.5 text-[13px] text-neutral-400">
          {p.status === "completed" ? (
            <>
              <CircleCheck size={13} aria-hidden className="text-emerald-400" />
              Completed <Ago ms={p.statusAt ?? p.created} />
            </>
          ) : (
            <span className="tabular-nums">{p.votes === 1 ? "1 vote" : `${p.votes} votes`}</span>
          )}
        </span>
      </span>
    </a>
  );
}

/** Axiom's quick add: a title, posted straight into the column as a request by Axiom. */
function AddItem({ status, onAdded }: { status: Status; onAdded: () => void }) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const form = new FormData();
    form.set("title", title);
    form.set("status", status);
    try {
      await api.create(form);
      setTitle("");
      setOpen(false);
      onAdded();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (!open)
    return (
      <Button variant="ghost" size="sm" className="mt-2 self-start" onClick={() => setOpen(true)}>
        <Plus size={14} aria-hidden />
        Add to {STATUS_LABEL[status]}
      </Button>
    );
  return (
    <form onSubmit={submit} className="mt-3 grid gap-2">
      <label className="grid">
        <span className="sr-only">New item for {STATUS_LABEL[status]}</span>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          maxLength={LIMITS.title[1]}
          placeholder="What's coming?"
          className={FIELD}
        />
      </label>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy || title.trim().length < LIMITS.title[0]}>
          Add
        </Button>
      </div>
    </form>
  );
}
