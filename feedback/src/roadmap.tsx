/**
 * The roadmap: Planned, In progress and Completed, built from the posts'
 * statuses, so a post moves here when Axiom marks it. Signed in as Axiom,
 * cards drag between and within columns with dnd kit (mouse, pen or touch; a
 * drop sets the status and the place, and a click without a drag still opens
 * the post), the keyboard does the same with Alt and the arrows, and each
 * column can take a new item straight away.
 */
import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import { DndContext, DragOverlay, PointerSensor, closestCenter, useDroppable, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CircleCheck, GripVertical, Plus } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Loader } from "@/components/motion/loader";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { column, posBetween } from "../shared/rank";
import { LIMITS, ROADMAP, STATUS_LABEL, type PostSummary, type Status } from "../shared/types";
import { api } from "./api";
import { navigate } from "./router";
import { Ago, CARD, Empty, FIELD, SQUARE, STATUS_STYLE } from "./ui";

const COMPLETED_SHOWN = 10;
const SPRING = { type: "spring", mass: 0.8, stiffness: 320, damping: 28 } as const;
/** A column's own drop target (for an empty column, or below its last card), told apart from a card's id. */
const COL = "col:";

export function Roadmap({ admin }: { admin: boolean }) {
  const [posts, setPosts] = useState<PostSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const [allDone, setAllDone] = useState(false);
  // The click that ends a drag mustn't open the card it dropped.
  const dropped = useRef(false);
  // A few pixels of movement before a drag starts, so a click or a tap still opens the post.
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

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

  /** A drop on a card puts the dragged one in its place (after it, moving down its own column); a drop on a column, at its foot. */
  const dragEnd = ({ active, over }: DragEndEvent) => {
    setDragging(null);
    dropped.current = true;
    setTimeout(() => (dropped.current = false));
    if (!over || !posts) return;
    const id = Number(active.id);
    const target = String(over.id);
    if (target.startsWith(COL)) {
      const status = target.slice(COL.length) as Status;
      return void move(id, status, column(posts, status).length);
    }
    const onto = posts.find((p) => p.id === Number(target));
    if (!onto || onto.id === id) return;
    const list = column(posts, onto.status);
    const j = list.findIndex((p) => p.id === onto.id);
    const from = list.findIndex((p) => p.id === id);
    void move(id, onto.status, from >= 0 && from < j ? j + 1 : j);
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

  const held = dragging === null ? undefined : posts.find((p) => p.id === dragging);
  const open = (e: MouseEvent, id: number) => (dropped.current ? e.preventDefault() : navigate(`/posts/${id}`)(e));

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="text-[20px] font-semibold tracking-[-0.02em] text-neutral-50">Roadmap</h1>
        {admin && <p className="text-[13px] text-neutral-400">Drag cards between columns, or focus one and press Alt with the arrow keys. A card's column is its status.</p>}
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragStart={(e) => setDragging(Number(e.active.id))} onDragCancel={() => setDragging(null)} onDragEnd={dragEnd}>
        <div className="grid gap-8 md:grid-cols-3 md:gap-4">
          {columns.map(({ status, cards }) => {
            const { icon: Icon, className: tone } = STATUS_STYLE[status];
            const shown = status === "completed" && !allDone ? cards.slice(0, COMPLETED_SHOWN) : cards;
            return (
              <section key={status} aria-labelledby={`col-${status}`} className="flex min-w-0 flex-col">
                <h2 id={`col-${status}`} className="flex h-8 items-center gap-2 border-b border-border text-[13px] font-medium text-neutral-100">
                  <Icon size={14} aria-hidden className={tone} />
                  {STATUS_LABEL[status]}
                  <span className="font-normal tabular-nums text-neutral-400">{cards.length}</span>
                </h2>
                <Column status={status} ids={shown.map((p) => p.id)} dragging={dragging !== null}>
                  {shown.map((p) => (
                    <motion.li key={p.id} layout transition={SPRING} className="relative">
                      <RoadmapCard post={p} admin={admin} held={dragging === p.id} onOpen={open} onKeyDown={keys(p)} />
                    </motion.li>
                  ))}
                  {cards.length === 0 && <li className="rounded-md border border-dashed border-border px-3 py-6 text-center text-[12px] text-neutral-400">Nothing here yet</li>}
                </Column>
                {status === "completed" && cards.length > COMPLETED_SHOWN && (
                  <Button variant="ghost" size="sm" className={cn(SQUARE, "mt-2 self-start")} onClick={() => setAllDone((v) => !v)}>
                    {allDone ? "Show fewer" : `Show ${cards.length - COMPLETED_SHOWN} more`}
                  </Button>
                )}
                {admin && <AddItem status={status} onAdded={load} />}
              </section>
            );
          })}
        </div>
        <DragOverlay>{held && <CardFace post={held} admin lifted />}</DragOverlay>
      </DndContext>
    </div>
  );
}

/** A column's list: its cards sort within it, and the column itself takes a drop below them. */
function Column({ status, ids, dragging, children }: { status: Status; ids: number[]; dragging: boolean; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: `${COL}${status}` });
  return (
    <SortableContext items={ids} strategy={verticalListSortingStrategy}>
      <ol ref={setNodeRef} className={cn("mt-3 grid min-h-16 content-start gap-2 rounded-md transition-colors", dragging && "outline-1 outline-border outline-dashed", isOver && "bg-white/[0.03]")}>
        {children}
      </ol>
    </SortableContext>
  );
}

function RoadmapCard({ post: p, admin, held, onOpen, onKeyDown }: { post: PostSummary; admin: boolean; held: boolean; onOpen: (e: MouseEvent, id: number) => void; onKeyDown: (e: KeyboardEvent) => void }) {
  const { setNodeRef, listeners, transform, transition, isOver } = useSortable({ id: p.id, disabled: !admin });
  return (
    <a
      ref={setNodeRef}
      href={`/posts/${p.id}`}
      onClick={(e) => onOpen(e, p.id)}
      data-card={p.id}
      // Only the pointer listeners: the card stays a link (dnd kit's attributes would make it a button), and Alt+arrows move it.
      {...(admin ? listeners : {})}
      onKeyDown={onKeyDown}
      aria-keyshortcuts={admin ? "Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight" : undefined}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("block rounded-lg focus-visible:outline-2 focus-visible:outline-focus", held && "opacity-40", isOver && !held && "ring-1 ring-focus/50")}
    >
      <CardFace post={p} admin={admin} />
    </a>
  );
}

function CardFace({ post: p, admin, lifted }: { post: PostSummary; admin: boolean; lifted?: boolean }) {
  return (
    <span
      className={cn(
        CARD,
        "group flex gap-2 p-3 transition-colors hover:border-white/20 active:opacity-90",
        admin && "cursor-grab touch-none active:cursor-grabbing",
        lifted && "cursor-grabbing border-white/20 shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_16px_48px_rgba(0,0,0,0.36)]",
      )}
    >
      {admin && <GripVertical size={14} aria-hidden className="mt-0.5 -ml-1 shrink-0 text-neutral-600 group-hover:text-neutral-400" />}
      <span className="min-w-0">
        <span className="block text-[14px] leading-snug font-medium text-pretty break-words text-neutral-100">{p.title}</span>
        <span className="mt-1 flex items-center gap-1.5 text-[12px] text-neutral-400">
          {p.status === "completed" ? (
            <>
              <CircleCheck size={12} aria-hidden className="text-emerald-300" />
              Completed <Ago ms={p.statusAt ?? p.created} />
            </>
          ) : (
            <span className="tabular-nums">{p.votes === 1 ? "1 vote" : `${p.votes} votes`}</span>
          )}
        </span>
      </span>
    </span>
  );
}

/** Axiom's quick add: a title, posted straight into the column as a feature request by Axiom. */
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
    form.set("tag", "feature");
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
      <Button variant="ghost" size="sm" className={cn(SQUARE, "mt-2 self-start")} onClick={() => setOpen(true)}>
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
        <Button className={SQUARE} type="button" variant="ghost" size="sm" onClick={() => setOpen(false)}>
          Cancel
        </Button>
        <Button className={SQUARE} type="submit" size="sm" disabled={busy || title.trim().length < LIMITS.title[0]}>
          Add
        </Button>
      </div>
    </form>
  );
}
