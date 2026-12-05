// SPDX-License-Identifier: GPL-3.0-or-later
/** The pieces every view of the board shares: status badges, names, times, votes and attachments. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import {
  BadgeCheck,
  CalendarClock,
  ChevronUp,
  CircleCheck,
  CircleDot,
  CircleX,
  Copy,
  Eye,
  FileText,
  Hammer,
  Paperclip,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { FILE_TYPES, LIMITS, STATUS_LABEL, fileType, isImage, isLocked, type Author, type FileInfo, type PostSummary, type Status } from "../shared/types";
import { api, fileUrl, myName } from "./api";

export const ICON_URL = "/icon.svg";

/** A surface on the page: the privacy page's card. */
export const CARD = "rounded-xl border border-white/10 bg-white/[0.03]";

export const FIELD =
  "w-full rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[15px] leading-relaxed text-neutral-100 placeholder:text-neutral-400 transition-colors hover:border-white/20 focus-visible:border-transparent focus-visible:outline-2 focus-visible:outline-focus disabled:opacity-50";

/** Section labels: small caps, as on the privacy page. */
export const LABEL = "text-[13px] font-semibold tracking-[0.08em] text-neutral-400 uppercase";

export const STATUS_STYLE: Record<Status, { icon: LucideIcon; className: string }> = {
  open: { icon: CircleDot, className: "bg-white/[0.06] text-neutral-300" },
  review: { icon: Eye, className: "bg-cyan-500/10 text-cyan-300" },
  planned: { icon: CalendarClock, className: "bg-sky-500/10 text-sky-300" },
  started: { icon: Hammer, className: "bg-amber-500/10 text-amber-300" },
  completed: { icon: CircleCheck, className: "bg-emerald-500/10 text-emerald-300" },
  rejected: { icon: CircleX, className: "bg-rose-500/10 text-rose-300" },
  duplicate: { icon: Copy, className: "bg-white/[0.06] text-neutral-400" },
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  const { icon: Icon, className: tone } = STATUS_STYLE[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-2 text-[12px] font-medium", tone, className)}>
      <Icon size={13} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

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

/** The list's vote button: an arrow over the count, filled once you've voted. */
export function VoteChip({ post, onChange }: { post: PostSummary; onChange: (p: PostSummary) => void }) {
  const { toggle, locked } = useVote(post, onChange);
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
        "flex h-14 w-12 shrink-0 flex-col items-center justify-center rounded-lg border text-[15px] font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:cursor-not-allowed",
        post.voted ? "border-focus/50 bg-focus/15 text-focus" : "border-white/10 bg-white/[0.03] text-neutral-200 hover:border-white/25 hover:bg-white/[0.06]",
        locked && "border-white/5 bg-transparent text-neutral-400 hover:border-white/5 hover:bg-transparent",
      )}
    >
      <ChevronUp size={18} aria-hidden strokeWidth={2.5} />
      {post.votes}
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
            <a key={f.key} href={fileUrl(f.key)} target="_blank" rel="noreferrer" className="rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
              <img src={fileUrl(f.key)} alt={f.name} loading="lazy" className="h-28 max-w-56 rounded-lg border border-white/10 object-cover transition-opacity hover:opacity-90" />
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
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-[13px] text-neutral-200 transition-colors hover:border-white/25 focus-visible:outline-2 focus-visible:outline-focus"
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

/** Choosing attachments for a post or comment: checked here first, so a refusal comes before the upload. */
export function FilePicker({ files, onChange, disabled }: { files: File[]; onChange: (f: File[]) => void; disabled?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    const ok: File[] = [];
    for (const f of list ?? []) {
      if (!fileType(f.name)) toast.error(`${f.name} can't be attached. Images, PDF, text, .py, .tns and .axiom files can.`);
      else if (f.size > LIMITS.fileBytes) toast.error(`${f.name} is over ${LIMITS.fileBytes / 1024 / 1024} MB.`);
      else ok.push(f);
    }
    const next = [...files, ...ok];
    if (next.length > LIMITS.files) toast.error(`Attach at most ${LIMITS.files} files.`);
    onChange(next.slice(0, LIMITS.files));
  };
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
      <Button type="button" variant="ghost" size="sm" onClick={() => input.current?.click()} disabled={disabled || files.length >= LIMITS.files} className="-ml-2">
        <Paperclip size={14} aria-hidden />
        Attach files
      </Button>
      {files.map((f, i) => (
        <span key={`${f.name}-${i}`} className="inline-flex max-w-full items-center gap-1 rounded-full border border-white/10 py-0.5 pr-1 pl-2.5 text-[12px] text-neutral-300">
          <span className="truncate">{f.name}</span>
          <button
            type="button"
            aria-label={`Remove ${f.name}`}
            onClick={() => onChange(files.filter((_, j) => j !== i))}
            className="grid size-6 place-items-center rounded-full text-neutral-400 transition-colors hover:bg-white/10 hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-focus"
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
      <span aria-hidden className="grid size-10 place-items-center rounded-lg bg-white/[0.06] text-neutral-400">
        <Icon size={18} />
      </span>
      <p className="mt-3 text-[15px] font-medium text-neutral-100">{title}</p>
      {children && <p className="mt-1 max-w-prose text-[14px] text-neutral-400">{children}</p>}
    </div>
  );
}
