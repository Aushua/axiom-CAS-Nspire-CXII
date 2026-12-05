// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One request: what was asked, its votes ("{n} people voted", never who),
 * and the discussion, with one level of replies. Completed, rejected and
 * duplicate requests are locked: no more votes or replies, except from Axiom.
 * Signed in as Axiom, the title can be edited and a Moderation card sets the status and deletes.
 */
import { useCallback, useEffect, useState, type FormEvent, type KeyboardEvent } from "react";
import { ArrowLeft, Lock, MessageSquare, Pencil, SearchX, Shield, ThumbsUp } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { CopyButton } from "@/components/motion/copy-button";
import { DeleteButton } from "@/components/motion/delete-button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/motion/dropdown-menu";
import { Loader } from "@/components/motion/loader";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { LIMITS, STATUSES, STATUS_LABEL, isLocked, type Comment, type FileInfo, type PostPage, type PostSummary, type Status } from "../shared/types";
import { api } from "./api";
import { go, navigate } from "./router";
import { Ago, Attachments, Avatar, CARD, Empty, FIELD, FilePicker, LABEL, Name, PostingAs, StatusBadge, useMyName, useVote, votedLine } from "./ui";

const LOCK_REASON: Partial<Record<Status, string>> = {
  completed: "This is done, so voting and replies are closed.",
  rejected: "We've decided against this, so voting and replies are closed.",
  duplicate: "This was asked before, so voting and replies are closed. Vote on the original instead.",
};

export function PostView({ id, admin }: { id: number; admin: boolean }) {
  const [page, setPage] = useState<PostPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.post(id).then(setPage, (e: Error) => setError(e.message)), [id]);
  useEffect(() => void load(), [load]);

  const back = (
    <a href="/" onClick={navigate("/")} className="inline-flex items-center gap-1.5 rounded text-[14px] text-neutral-400 transition-colors hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-focus">
      <ArrowLeft size={14} aria-hidden />
      All requests
    </a>
  );
  if (error)
    return (
      <div className="mx-auto grid max-w-3xl gap-6">
        {back}
        <Empty icon={SearchX} title="Request not found">
          {error}
        </Empty>
      </div>
    );
  if (!page)
    return (
      <div className="grid place-items-center py-24">
        <Loader size={24} label="Loading the request" />
      </div>
    );

  const { post, comments } = page;
  const locked = isLocked(post.status);
  const setPost = (p: PostSummary) => setPage((pg) => pg && { ...pg, post: { ...pg.post, ...p } });
  const filesOf = (commentId: number | null) => post.files.filter((f) => f.commentId === commentId);
  const roots = comments.filter((c) => c.parentId === null);

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      {back}
      <article className={cn(CARD, "p-6")}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={post.status} />
          {post.status === "duplicate" && post.dupOf && (
            <a href={`/posts/${post.dupOf}`} onClick={navigate(`/posts/${post.dupOf}`)} className="text-[13px] text-focus hover:underline focus-visible:outline-2 focus-visible:outline-focus">
              of #{post.dupOf}
              {page.dupTitle ? `: ${page.dupTitle}` : ""}
            </a>
          )}
        </div>
        <Title post={post} admin={admin} onSaved={load} />
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-neutral-400">
          <Avatar author={post} size={20} />
          <Name author={post} />
          <span aria-hidden>·</span>
          <Ago ms={post.created} />
          <span aria-hidden>·</span>
          <span className="tabular-nums">#{post.id}</span>
        </p>
        {post.body && <p className="mt-5 max-w-prose text-[15px] leading-[1.7] whitespace-pre-wrap break-words text-neutral-300">{post.body}</p>}
        <Attachments files={filesOf(null)} />

        <VoteRow post={post} onChange={setPost} />
        {locked && (
          <p className="mt-4 flex items-start gap-2 rounded-lg bg-white/[0.04] px-3 py-2.5 text-[14px] text-neutral-300">
            <Lock size={15} aria-hidden className="mt-0.5 shrink-0 text-neutral-400" />
            {LOCK_REASON[post.status]}
          </p>
        )}
      </article>

      {admin && <Moderation post={post} onChange={load} />}

      <section aria-labelledby="discussion" className="grid gap-4">
        <h2 id="discussion" className="mt-4 flex items-center gap-2 text-[18px] font-semibold text-neutral-50">
          Discussion
          <span className="rounded-full bg-white/[0.06] px-2 text-[13px] font-medium tabular-nums text-neutral-400">{comments.length}</span>
        </h2>
        {(!locked || admin) && <CommentForm postId={post.id} admin={admin} onPosted={load} />}
        {roots.length === 0 ? (
          <p className="flex items-center gap-2 text-[14px] text-neutral-400">
            <MessageSquare size={14} aria-hidden />
            No comments yet.
          </p>
        ) : (
          <ol className="grid gap-4">
            {roots.map((c) => (
              <li key={c.id}>
                <CommentItem comment={c} files={filesOf(c.id)} canReply={!locked || admin} admin={admin} postId={post.id} onChange={load} />
                {comments.some((r) => r.parentId === c.id) && (
                  <ol className="mt-3 ml-4 grid gap-3 border-l border-white/10 pl-4 sm:ml-10">
                    {comments
                      .filter((r) => r.parentId === c.id)
                      .map((r) => (
                        <li key={r.id}>
                          <CommentItem comment={r} files={filesOf(r.id)} canReply={false} admin={admin} postId={post.id} onChange={load} />
                        </li>
                      ))}
                  </ol>
                )}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

const TITLE = "text-[clamp(1.5rem,4vw,2rem)] leading-tight font-semibold tracking-[-0.02em] text-neutral-50";

/** The request's title; signed in as Axiom, Edit turns it into a field (Enter saves, Escape cancels). */
function Title({ post, admin, onSaved }: { post: PostSummary; admin: boolean; onSaved: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (draft === null || busy) return;
    if (draft.trim() === post.title) return setDraft(null);
    setBusy(true);
    try {
      await api.update(post.id, { title: draft });
      toast.success("Title saved.");
      setDraft(null);
      onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  if (draft === null)
    return (
      <div className="mt-3 flex items-start gap-2">
        <h1 className={cn(TITLE, "min-w-0 flex-1 text-balance break-words")}>{post.title}</h1>
        {admin && (
          <Button variant="ghost" size="sm" onClick={() => setDraft(post.title)} className="mt-1 shrink-0">
            <Pencil size={14} aria-hidden />
            Edit title
          </Button>
        )}
      </div>
    );
  return (
    <form onSubmit={save} className="mt-3 grid gap-2">
      <label className="grid">
        <span className="sr-only">Title</span>
        <input
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
          maxLength={LIMITS.title[1]}
          className={cn(FIELD, TITLE, "py-1.5")}
        />
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || draft.trim().length < LIMITS.title[0]}>
          {busy ? "Saving…" : "Save title"}
        </Button>
        <Button type="button" variant="ghost" size="sm" onClick={() => setDraft(null)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

function VoteRow({ post, onChange }: { post: PostSummary; onChange: (p: PostSummary) => void }) {
  const { toggle, locked, busy } = useVote(post, onChange);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-white/[0.07] pt-5">
      <Button onClick={toggle} disabled={locked || busy} variant={post.voted ? "secondary" : "primary"} aria-pressed={post.voted} sound>
        <ThumbsUp size={15} aria-hidden className={cn(post.voted && "fill-current text-focus")} />
        {post.voted ? "Voted" : "Vote for this"}
      </Button>
      <span className="text-[14px] tabular-nums text-neutral-300" aria-live="polite">
        {votedLine(post.votes)}
      </span>
      <CopyButton value={() => location.href} showLabel labels={{ copy: "Copy link", copied: "Copied" }} className="ml-auto" />
    </div>
  );
}

function CommentItem({ comment: c, files, canReply, admin, postId, onChange }: { comment: Comment; files: FileInfo[]; canReply: boolean; admin: boolean; postId: number; onChange: () => void }) {
  const [replying, setReplying] = useState(false);
  return (
    <div className="flex gap-3">
      <Avatar author={c} />
      <div className="min-w-0 flex-1">
        <div className={cn(CARD, "px-4 py-3", c.admin && "border-focus/25 bg-focus/[0.05]")}>
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-neutral-400">
            <Name author={c} />
            <span aria-hidden>·</span>
            <Ago ms={c.created} />
          </p>
          <p className="mt-1.5 text-[15px] leading-relaxed whitespace-pre-wrap break-words text-neutral-200">{c.body}</p>
          <Attachments files={files} />
        </div>
        <div className="mt-1 flex items-center gap-1">
          {canReply && !replying && (
            <Button variant="ghost" size="sm" onClick={() => setReplying(true)}>
              Reply
            </Button>
          )}
          {admin && (
            <DeleteButton
              onDelete={async () => {
                await api.removeComment(c.id);
                onChange();
              }}
              labels={{ delete: "Delete comment" }}
            />
          )}
        </div>
        {replying && (
          <div className="mt-2">
            <CommentForm
              postId={postId}
              parent={c.id}
              admin={admin}
              onPosted={() => {
                setReplying(false);
                onChange();
              }}
              onCancel={() => setReplying(false)}
            />
          </div>
        )}
      </div>
    </div>
  );
}

function CommentForm({ postId, parent, admin, onPosted, onCancel }: { postId: number; parent?: number; admin: boolean; onPosted: () => void; onCancel?: () => void }) {
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const name = useMyName();

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!body.trim() || busy) return;
    setBusy(true);
    const form = new FormData();
    form.set("body", body);
    if (parent) form.set("parent", String(parent));
    for (const f of files) form.append("files", f);
    try {
      await api.comment(postId, form);
      setBody("");
      setFiles([]);
      onPosted();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  // Ctrl+Enter (⌘+Enter on a Mac) posts, as in most comment boxes.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit();
    if (e.key === "Escape" && onCancel) onCancel();
  };

  return (
    <form onSubmit={submit} className={cn(CARD, "grid gap-3 p-4")}>
      <label className="grid">
        <span className="sr-only">{parent ? "Your reply" : "Your comment"}</span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={onKeyDown}
          rows={parent ? 2 : 3}
          maxLength={LIMITS.comment}
          autoFocus={!!parent}
          placeholder={parent ? "Write a reply" : "Leave a comment"}
          className={cn(FIELD, "resize-y")}
        />
      </label>
      <FilePicker files={files} onChange={setFiles} disabled={busy} />
      <div className="flex flex-wrap items-center gap-3">
        <PostingAs name={name} admin={admin} />
        <div className="ml-auto flex gap-2">
          {onCancel && (
            <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
              Cancel
            </Button>
          )}
          <Button type="submit" size="sm" disabled={!body.trim() || busy}>
            {busy ? "Posting…" : parent ? "Reply" : "Comment"}
          </Button>
        </div>
      </div>
    </form>
  );
}

/** Axiom's controls for a request: its status (which also places it on the roadmap), and delete. */
function Moderation({ post, onChange }: { post: PostSummary; onChange: () => void }) {
  const [dup, setDup] = useState(post.dupOf ? String(post.dupOf) : "");
  const update = async (change: Parameters<typeof api.update>[1], done: string) => {
    try {
      await api.update(post.id, change);
      toast.success(done);
      onChange();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <section aria-label="Moderation" className={cn(CARD, "grid gap-4 border-focus/25 p-5")}>
      <p className={cn(LABEL, "flex items-center gap-2")}>
        <Shield size={14} aria-hidden />
        Moderation
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[14px] text-neutral-300">Status</span>
        <DropdownMenu sound>
          <DropdownMenuTrigger>
            <Button variant="secondary" size="sm">
              {STATUS_LABEL[post.status]}
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-52">
            <DropdownMenuRadioGroup value={post.status} onValueChange={(s) => update({ status: s as Status }, `Marked ${STATUS_LABEL[s as Status].toLowerCase()}.`)}>
              {STATUSES.map((s) => (
                <DropdownMenuRadioItem key={s} value={s} closeOnSelect>
                  {STATUS_LABEL[s]}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
        {post.status === "duplicate" && (
          <form
            className="flex items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void update({ dupOf: dup ? Number(dup) : null }, "Linked to the original.");
            }}
          >
            <label className="flex items-center gap-2 text-[14px] text-neutral-300">
              of #
              <input value={dup} onChange={(e) => setDup(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className={cn(FIELD, "h-8 w-20 py-1 tabular-nums")} aria-label="The original request's number" />
            </label>
            <Button type="submit" variant="ghost" size="sm">
              Save
            </Button>
          </form>
        )}
        <div className="ml-auto">
          <DeleteButton
            onDelete={async () => {
              await api.remove(post.id);
              toast.success("Request deleted.");
              go("/");
            }}
            labels={{ delete: "Delete request" }}
          />
        </div>
      </div>
      <p className="text-[13px] text-neutral-400">Planned, In progress and Completed put it on the roadmap. Completed, Rejected and Duplicate lock voting and replies.</p>
    </section>
  );
}
