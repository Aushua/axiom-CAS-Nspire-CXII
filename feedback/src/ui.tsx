// SPDX-License-Identifier: GPL-3.0-or-later
/** The pieces every view of the board shares: status and tag badges, names, times, votes, Markdown, and attachments. */
import { Suspense, lazy, useEffect, useRef, useState, type ComponentProps, type DragEvent, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  BadgeCheck,
  Bug,
  CalendarClock,
  ChevronUp,
  CircleCheck,
  CircleDot,
  CircleX,
  Copy,
  Eye,
  FileText,
  Hammer,
  Lightbulb,
  MessageCircleQuestion,
  Paperclip,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { DigitSwap } from "@/components/motion/digit-swap";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { FILE_TYPES, LIMITS, STATUS_LABEL, TAGS, TAG_LABEL, fileType, isImage, isLocked, type Author, type FileInfo, type PostSummary, type Status, type Tag } from "../shared/types";
import { api, fileUrl, myName } from "./api";

export const ICON_URL = "/icon.svg";

/**
 * A surface: Axiom's card colour on its hairline, 8px corners (DESIGN.md: adjacent neutral surfaces and
 * one-pixel borders before any shadow). A list is one surface with hairlines between its rows, not a card per row.
 */
export const CARD = "rounded-lg border border-border bg-card";

/** Buttons are 6px rectangles here; beUI's default pill is kept for the calculator's own page. */
export const SQUARE = "rounded-md";

export const FIELD =
  "w-full rounded-md border border-border bg-background px-3 py-2 text-[14px] leading-relaxed text-neutral-100 placeholder:text-neutral-400 transition-colors hover:border-white/20 focus-visible:border-transparent focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50";

/** Section labels: small caps, as on the privacy page. */
export const LABEL = "text-[13px] font-semibold tracking-[0.08em] text-neutral-400 uppercase";

/** Each status's icon and its colour. Only the icon is tinted: the label says the status, so colour is never the only cue. */
export const STATUS_STYLE: Record<Status, { icon: LucideIcon; className: string }> = {
  open: { icon: CircleDot, className: "text-neutral-400" },
  review: { icon: Eye, className: "text-cyan-300" },
  planned: { icon: CalendarClock, className: "text-sky-300" },
  started: { icon: Hammer, className: "text-amber-300" },
  completed: { icon: CircleCheck, className: "text-emerald-300" },
  rejected: { icon: CircleX, className: "text-rose-300" },
  duplicate: { icon: Copy, className: "text-neutral-400" },
};

/** A compact status pill: hairline, tinted icon, neutral label. */
export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const { icon: Icon, className: tone } = STATUS_STYLE[status];
  return (
    <span className={cn("inline-flex h-5 items-center gap-1 rounded-full border border-border pr-2 pl-1.5 text-[12px] font-medium whitespace-nowrap text-neutral-200", className)}>
      <Icon size={12} aria-hidden className={tone} />
      {STATUS_LABEL[status]}
    </span>
  );
}

export const TAG_ICON: Record<Tag, LucideIcon> = { bug: Bug, feature: Lightbulb, question: MessageCircleQuestion };

/** A post's kind, as quiet text in its byline: the status is the one pill. */
export function TagBadge({ tag }: { tag: Tag }) {
  const Icon = TAG_ICON[tag];
  return (
    <span className="inline-flex items-center gap-1 text-[12px] font-medium whitespace-nowrap text-neutral-300">
      <Icon size={12} aria-hidden className="text-neutral-400" />
      {TAG_LABEL[tag]}
    </span>
  );
}

/** The quiet dot between the parts of a byline, as in Axiom's command palette. */
export const Dot = () => <span aria-hidden className="inline-block size-[3px] shrink-0 rounded-full bg-current opacity-50" />;

// Markdown and the editor are big, so they load the first time they're needed; until then the text shows plain.
const LazyProse = lazy(() => import("./prose"));
const LazyEditor = lazy(() => import("./editor"));
const PROSE = "text-[14px] leading-[1.65] break-words text-neutral-300";

/** A post's description or a comment, as Markdown. */
export const Prose = ({ text, className }: { text: string; className?: string }) => (
  <Suspense fallback={<p className={cn(PROSE, "whitespace-pre-wrap", className)}>{text}</p>}>
    <LazyProse text={text} className={cn(PROSE, className)} />
  </Suspense>
);

export const MarkdownEditor = (props: ComponentProps<typeof LazyEditor>) => (
  <Suspense fallback={<div aria-hidden className="rounded-md border border-border bg-background" style={{ height: `calc(${props.rows ?? 4} * 1.65em * 0.875 + 3.25rem)` }} />}>
    <LazyEditor {...props} />
  </Suspense>
);

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_536_000_000],
  ["month", 2_592_000_000],
  ["week", 604_800_000],
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function ago(ms: number, now = Date.now()): string {
  const d = ms - now;
  for (const [unit, size] of STEPS) if (Math.abs(d) >= size) return rtf.format(Math.round(d / size), unit);
  return "just now";
}

export const Ago = ({ ms }: { ms: number }) => (
  <time dateTime={new Date(ms).toISOString()} title={new Date(ms).toLocaleString()} className="tabular-nums">
    {ago(ms)}
  </time>
);

const AVATAR_TONES = ["bg-sky-500/20 text-sky-200", "bg-emerald-500/20 text-emerald-200", "bg-amber-500/20 text-amber-200", "bg-rose-500/20 text-rose-200", "bg-cyan-500/20 text-cyan-200", "bg-lime-500/20 text-lime-200", "bg-orange-500/20 text-orange-200"];

/** A person's initials on a colour their name picks; Axiom's own mark for the maintainer. */
export function Avatar({ author, size = 32 }: { author: Author; size?: number }) {
  if (author.admin) return <img src={ICON_URL} alt="" width={size} height={size} className="shrink-0 rounded-lg" style={{ width: size, height: size }} />;
  const tone = AVATAR_TONES[[...author.name].reduce((n, ch) => n + ch.charCodeAt(0), 0) % AVATAR_TONES.length];
  const initials = author.name.split(" ").map((w) => w[0]).join("");
  return (
    <span aria-hidden className={cn("grid shrink-0 place-items-center rounded-full font-semibold", tone)} style={{ width: size, height: size, fontSize: size * 0.38 }}>
      {initials}
    </span>
  );
}

export function Name({ author }: { author: Author }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-medium", author.admin ? "text-focus" : "text-neutral-200")}>
      {author.name}
      {author.admin && <BadgeCheck size={14} aria-label="(the Axiom team)" />}
    </span>
  );
}

/** "No votes yet", "1 person voted", "12 people voted". */
export const votedLine = (n: number) => (n === 0 ? "No votes yet" : n === 1 ? "1 person voted" : `${n} people voted`);

/**
 * Voting on a post: the count moves at once and goes back if the board refuses. `onChange` hears the
 * outcome so the list or page keeps it.
 */
export function useVote(post: PostSummary, onChange: (p: PostSummary) => void) {
  const [busy, setBusy] = useState(false);
  const locked = isLocked(post.status);
  const toggle = async () => {
    if (busy || locked) return;
    setBusy(true);
    onChange({ ...post, voted: !post.voted, votes: post.votes + (post.voted ? -1 : 1) });
    try {
      const r = await api.vote(post.id);
      onChange({ ...post, ...r });
    } catch (e) {
      onChange(post);
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { toggle, locked, busy };
}

/** The list's vote button: an arrow over the count, which rolls when it changes; the accent once you've voted. */
export function VoteChip({ post, onChange }: { post: PostSummary; onChange: (p: PostSummary) => void }) {
  const { toggle, locked } = useVote(post, onChange);
  const before = useRef(post.votes);
  const direction = post.votes >= before.current ? "up" : "down";
  before.current = post.votes;
  return (
    <motion.button
      type="button"
      onClick={toggle}
      disabled={locked}
      aria-pressed={post.voted}
      aria-label={`${post.voted ? "Remove your vote" : "Vote"} for ${post.title}. ${votedLine(post.votes)}.`}
      whileTap={locked ? undefined : { scale: 0.94 }}
      transition={{ type: "spring", mass: 0.8, stiffness: 320, damping: 28 }}
      className={cn(
        "flex h-12 w-10 shrink-0 flex-col items-center justify-center gap-0.5 rounded-md border text-[13px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed",
        post.voted ? "border-focus/40 bg-focus/10 text-focus" : "border-border bg-background text-neutral-200 hover:border-white/20 hover:bg-muted",
        locked && "border-transparent bg-transparent text-neutral-500 hover:border-transparent hover:bg-transparent",
      )}
    >
      <ChevronUp size={16} aria-hidden strokeWidth={2.5} />
      <DigitSwap value={post.votes} direction={direction} />
    </motion.button>
  );
}

const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** A post's or comment's attachments: pictures as thumbnails, anything else as a download. */
export function Attachments({ files }: { files: FileInfo[] }) {
  if (!files.length) return null;
  const images = files.filter((f) => isImage(f.type));
  const others = files.filter((f) => !isImage(f.type));
  return (
    <div className="mt-4 grid gap-3">
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((f) => (
            <a key={f.key} href={fileUrl(f.key)} target="_blank" rel="noreferrer" className="rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              <img src={fileUrl(f.key)} alt={f.name} loading="lazy" className="h-28 max-w-56 rounded-md border border-border object-cover transition-opacity hover:opacity-90" />
            </a>
          ))}
        </div>
      )}
      {others.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {others.map((f) => (
            <li key={f.key}>
              <a
                href={fileUrl(f.key)}
                download={f.name}
                className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-background px-2.5 text-[13px] text-neutral-200 transition-colors hover:border-white/20 hover:bg-muted focus-visible:outline-2 focus-visible:outline-focus active:opacity-80"
              >
                <FileText size={14} aria-hidden className="text-neutral-400" />
                {f.name}
                <span className="tabular-nums text-neutral-400">{size(f.size)}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

const ACCEPT = Object.keys(FILE_TYPES)
  .map((e) => `.${e}`)
  .join(",");

/** `files` with those in `list` added, checked here first so a refusal comes before the upload (each refusal is a toast). */
export function addFiles(files: File[], list: FileList | null): File[] {
  const ok: File[] = [];
  for (const f of list ?? []) {
    if (!fileType(f.name)) toast.error(`${f.name} can't be attached. Images, PDF, text, .py, .tns and .axiom files can.`);
    else if (f.size > LIMITS.fileBytes) toast.error(`${f.name} is over ${LIMITS.fileBytes / 1024 / 1024} MB.`);
    else ok.push(f);
  }
  const next = [...files, ...ok];
  if (next.length > LIMITS.files) toast.error(`Attach at most ${LIMITS.files} files.`);
  return next.slice(0, LIMITS.files);
}

/** Files dragged over a form: "Drop your files here" across it, as Axiom says across its whole window. */
export function DropZone({ onFiles, disabled, className, children }: { onFiles: (list: FileList) => void; disabled?: boolean; className?: string; children: ReactNode }) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const files = (e: DragEvent) => !disabled && e.dataTransfer.types.includes("Files");
  // Capture, so the text box under the pointer (TipTap) never takes the files itself.
  return (
    <div
      className={cn("relative", className)}
      onDragEnterCapture={(e) => {
        if (!files(e)) return;
        depth.current += 1;
        setOver(true);
      }}
      onDragLeaveCapture={(e) => {
        if (!files(e)) return;
        depth.current = Math.max(0, depth.current - 1);
        if (!depth.current) setOver(false);
      }}
      onDragOverCapture={(e) => {
        if (!files(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
      }}
      onDropCapture={(e) => {
        if (!files(e)) return;
        e.preventDefault();
        e.stopPropagation();
        depth.current = 0;
        setOver(false);
        onFiles(e.dataTransfer.files);
      }}
    >
      {children}
      {over && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center rounded-lg border border-dashed border-focus/60 bg-background/90">
          <div className="text-center">
            <p className="text-[15px] font-medium text-neutral-100">Drop your files here</p>
            <p className="mt-1 text-[13px] text-neutral-400">Images, PDF, text, .py, .tns or .axiom, up to {LIMITS.files}</p>
          </div>
        </div>
      )}
    </div>
  );
}

/** Choosing attachments for a post or comment. */
export function FilePicker({ files, onChange, disabled }: { files: File[]; onChange: (f: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => onChange(addFiles(files, list));
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={ACCEPT}
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <Button type="button" variant="ghost" size="sm" onClick={() => input.current?.click()} disabled={disabled || files.length >= LIMITS.files} className={cn(SQUARE, "-ml-2")}>
        <Paperclip size={14} aria-hidden />
        Attach files
      </Button>
      {files.map((f, i) => (
        <span key={`${f.name}-${i}`} className="inline-flex h-7 max-w-full items-center gap-1 rounded-md border border-border bg-background pr-0.5 pl-2.5 text-[12px] text-neutral-300">
          <span className="truncate">{f.name}</span>
          <button
            type="button"
            aria-label={`Remove ${f.name}`}
            onClick={() => onChange(files.filter((_, j) => j !== i))}
            className="grid size-6 place-items-center rounded-[4px] text-neutral-400 transition-colors hover:bg-white/10 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-focus"
          >
            <X size={12} aria-hidden />
          </button>
        </span>
      ))}
    </div>
  );
}

/** This browser's two-word name, once it's worked out. */
export function useMyName(): string {
  const [name, setName] = useState("");
  useEffect(() => void myName.then(setName), []);
  return name;
}

/** The quiet line under a form that says which name it will post under. */
export function PostingAs({ name, admin }: { name: string; admin: boolean }) {
  return (
    <p className="text-[13px] text-neutral-400">
      {admin ? "Posting as " : "You'll appear as "}
      <span className={cn("font-medium", admin ? "text-focus" : "text-neutral-200")}>{admin ? "Axiom" : name}</span>
      {admin ? null : ". Your name is made up for you and stays with this browser."}
    </p>
  );
}

export function Empty({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className={cn(CARD, "flex flex-col items-center px-6 py-12 text-center")}>
      <Icon size={20} aria-hidden className="text-neutral-500" />
      <p className="mt-3 text-[14px] font-medium text-neutral-100">{title}</p>
      {children && <p className="mt-1 max-w-prose text-[13px] text-neutral-400">{children}</p>}
    </div>
  );
}

/**
 * Bug report, Feature request or General enquiry: one must be picked. A segmented control made of real radio
 * buttons, so the arrow keys move between them and a form can require one.
 */
export function TagPicker({ value, onChange }: { value: Tag | null; onChange: (t: Tag) => void }) {
  return (
    <fieldset className="inline-flex max-w-full flex-wrap gap-0.5 justify-self-start rounded-md border border-border bg-background p-0.5">
      <legend className="sr-only">Kind of post</legend>
      {TAGS.map((t) => {
        const Icon = TAG_ICON[t];
        return (
          <label
            key={t}
            className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[4px] px-2.5 text-[13px] font-medium text-neutral-400 transition-colors select-none hover:text-neutral-100 has-checked:bg-muted has-checked:text-neutral-50 has-focus-visible:outline-2 has-focus-visible:outline-focus active:opacity-80"
          >
            <input type="radio" name="tag" value={t} checked={value === t} onChange={() => onChange(t)} required className="sr-only" />
            <Icon size={14} aria-hidden />
            {TAG_LABEL[t]}
          </label>
        );
      })}
    </fieldset>
  );
}
