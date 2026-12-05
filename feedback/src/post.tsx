// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * One post: what was asked, its votes ("{n} people voted", never who), and
 * its discussion: comments with one level of replies, and between them each
 * change of status, title, description or tag, as GitHub shows an issue's.
 * Completed, rejected and duplicate posts are locked: no more votes or
 * replies, except from Axiom. Its author can edit it until then, and delete it
 * until Axiom takes it up; signed in as Axiom, a Moderation card sets the status and deletes.
 */
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Lock, MessageSquare, Pencil, SearchX, Shield, Tag as TagIcon, ThumbsUp } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { CopyButton } from "@/components/motion/copy-button";
import { DeleteButton } from "@/components/motion/delete-button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/motion/dropdown-menu";
import { Loader } from "@/components/motion/loader";
import { toast } from "@/features/cas/toast";
import { cn } from "@/lib/utils";
import { LIMITS, ROADMAP, STATUSES, STATUS_LABEL, isLocked, isStatus, isTag, type Comment, type FileInfo, type Post, type PostEvent, type PostPage, type PostSummary, type Status, type Tag } from "../shared/types";
import { api } from "./api";
import { go, navigate } from "./router";
import { Ago, Attachments, Avatar, CARD, Dot, DropZone, Empty, FIELD, FilePicker, LABEL, MarkdownEditor, Name, PostingAs, Prose, STATUS_STYLE, StatusBadge, TagBadge, TagPicker, addFiles, useMyName, useVote, votedLine , SQUARE } from "./ui";

const LOCK_REASON: Partial<Record<Status, string>> = {
  completed: "This is done, so voting and replies are closed.",
  rejected: "We've decided against this, so voting and replies are closed.",
  duplicate: "This was asked before, so voting and replies are closed. Vote on the original instead.",
};

export function PostView({ id, admin }: { id: number; admin: boolean }) {
  const [page, setPage] = useState<PostPage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const load = useCallback(() => api.post(id).then(setPage, (e: Error) => setError(e.message)), [id]);
  useEffect(() => void load(), [load]);

  const back = (
    <a href="/" onClick={navigate("/")} className="inline-flex items-center gap-1.5 rounded text-[14px] text-neutral-400 transition-colors hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-focus">
      <ArrowLeft size={14} aria-hidden />
      All posts
    </a>
  );
  if (error)
    return (
      <div className="mx-auto grid max-w-3xl gap-6">
        {back}
        <Empty icon={SearchX} title="Post not found">
          {error}
        </Empty>
      </div>
    );
  if (!page)
    return (
      <div className="grid place-items-center py-24">
        <Loader size={24} label="Loading the post" />
      </div>
    );

  const { post, comments } = page;
  const locked = isLocked(post.status);
  const setPost = (p: PostSummary) => setPage((pg) => pg && { ...pg, post: { ...pg.post, ...p } });
  const filesOf = (commentId: number | null) => post.files.filter((f) => f.commentId === commentId);
  const roots = comments.filter((c) => c.parentId === null);
  // Comments and changes in the order they happened.
  const timeline: { at: number; key: string; comment?: Comment; event?: PostEvent }[] = [
    ...roots.map((c) => ({ at: c.created, key: `c${c.id}`, comment: c })),
    ...page.events.map((e) => ({ at: e.created, key: `e${e.id}`, event: e })),
  ].sort((a, b) => a.at - b.at);
  const canEdit = admin || (post.mine && !locked);
  const canDelete = !admin && post.mine && !locked && !ROADMAP.includes(post.status);

  return (
    <div className="mx-auto grid max-w-3xl gap-6">
      {back}
      <article>
        <div className="flex flex-wrap items-center gap-2">
          <TagBadge tag={post.tag} />
          <StatusBadge status={post.status} />
          {post.status === "duplicate" && post.dupOf && (
            <a href={`/posts/${post.dupOf}`} onClick={navigate(`/posts/${post.dupOf}`)} className="text-[13px] text-focus hover:underline focus-visible:outline-2 focus-visible:outline-focus">
              of #{post.dupOf}
              {page.dupTitle ? `: ${page.dupTitle}` : ""}
            </a>
          )}
        </div>
        {editing ? (
          <EditPost post={post} onDone={() => (setEditing(false), void load())} onCancel={() => setEditing(false)} />
        ) : (
          <>
            <div className="mt-3 flex items-start gap-2">
              <h1 className={cn(TITLE, "min-w-0 flex-1 text-balance break-words")}>{post.title}</h1>
              {canEdit && (
                <Button variant="ghost" size="sm" onClick={() => setEditing(true)} className={cn(SQUARE, "mt-1 shrink-0")}>
                  <Pencil size={14} aria-hidden />
                  Edit
                </Button>
              )}
            </div>
            <p className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-neutral-400">
              <Avatar author={post} size={20} />
              <Name author={post} />
              <Dot />
              <Ago ms={post.created} />
              <Dot />
              <span className="tabular-nums">#{post.id}</span>
            </p>
            {post.body && <Prose text={post.body} className="mt-5 max-w-prose" />}
          </>
        )}
        <Attachments files={filesOf(null)} />

        <VoteRow post={post} onChange={setPost} canDelete={canDelete} />
        {locked && (
          <p className="mt-4 flex items-start gap-2 rounded-md border border-border bg-card px-3 py-2.5 text-[13px] text-neutral-300">
            <Lock size={15} aria-hidden className="mt-0.5 shrink-0 text-neutral-400" />
            {LOCK_REASON[post.status]}
          </p>
        )}
      </article>

      {admin && <Moderation post={post} onChange={load} />}

      <section aria-labelledby="discussion" className="grid gap-4">
        <h2 id="discussion" className="mt-6 flex items-baseline gap-2 border-t border-border pt-6 text-[15px] font-semibold text-neutral-50">
          Discussion
          <span className="text-[13px] font-normal tabular-nums text-neutral-400">{comments.length}</span>
        </h2>
        {(!locked || admin) && <CommentForm postId={post.id} admin={admin} onPosted={load} />}
        {timeline.length === 0 ? (
          <p className="flex items-center gap-2 text-[14px] text-neutral-400">
            <MessageSquare size={14} aria-hidden />
            No comments yet.
          </p>
        ) : (
          <ol className="grid gap-4">
            {timeline.map(({ key, comment: c, event }) =>
              event ? (
                <li key={key}>
                  <EventItem event={event} />
                </li>
              ) : (
                c && (
                  <li key={key}>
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
                )
              ),
            )}
          </ol>
        )}
      </section>
    </div>
  );
}

const TITLE = "text-[24px] leading-tight font-semibold tracking-[-0.025em] text-neutral-50";

/** The post's title, kind and description as a form; its author or Axiom saves them, and each change goes into the post's history. */
function EditPost({ post, onDone, onCancel }: { post: Post; onDone: () => void; onCancel: () => void }) {
  const [title, setTitle] = useState(post.title);
  const [tag, setTag] = useState<Tag>(post.tag);
  const [body, setBody] = useState(post.body);
  const [busy, setBusy] = useState(false);
  const save = async (e?: FormEvent) => {
    e?.preventDefault();
    if (busy || title.trim().length < LIMITS.title[0]) return;
    setBusy(true);
    try {
      await api.update(post.id, { title, tag, body });
      toast.success("Saved.");
      onDone();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={save} className="mt-3 grid gap-3" aria-label="Edit the post">
      <label className="grid">
        <span className="sr-only">Title</span>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Escape" && onCancel()}
          maxLength={LIMITS.title[1]}
          className={cn(FIELD, TITLE, "py-1.5")}
        />
      </label>
      <TagPicker value={tag} onChange={setTag} />
      <MarkdownEditor value={body} onChange={setBody} label="Description" rows={6} maxLength={LIMITS.body} disabled={busy} onSubmit={() => void save()} onCancel={onCancel} />
      <div className="flex gap-2">
        <Button className={SQUARE} type="submit" size="sm" disabled={busy || title.trim().length < LIMITS.title[0]}>
          {busy ? "Saving…" : "Save"}
        </Button>
        <Button className={SQUARE} type="button" variant="ghost" size="sm" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

const what = (e: PostEvent) => {
  if (e.kind === "body") return <>edited the description</>;
  if (e.kind === "title")
    return (
      <>
        changed the title from <s className="break-words text-neutral-500">{e.old}</s> to <span className="break-words text-neutral-200">{e.new}</span>
      </>
    );
  if (e.kind === "tag" && isTag(e.old) && isTag(e.new))
    return (
      <>
        changed the type from <TagBadge tag={e.old} /> to <TagBadge tag={e.new} />
      </>
    );
  if (e.kind === "status" && isStatus(e.old) && isStatus(e.new))
    return (
      <>
        changed the status from <StatusBadge status={e.old} /> to <StatusBadge status={e.new} />
      </>
    );
  return <>changed the post</>;
};

/** One change in the discussion: an icon on the thread's line, who, what, and when, as GitHub shows an issue's events. */
function EventItem({ event: e }: { event: PostEvent }) {
  const Icon = e.kind === "status" && isStatus(e.new) ? STATUS_STYLE[e.new].icon : e.kind === "tag" ? TagIcon : Pencil;
  return (
    <div className="relative flex items-center gap-3 text-[14px] text-neutral-400">
      {/* The line runs into the gaps above and below, so a run of changes reads as one thread. */}
      <span aria-hidden className="absolute -top-2 -bottom-2 left-4 w-px -translate-x-1/2 bg-white/10" />
      <span aria-hidden className="relative grid size-8 shrink-0 place-items-center">
        {/* Opaque underneath, as a status's tint is see-through and the line would show. */}
        <span className="rounded-full bg-background">
          <span className={cn("grid size-7 place-items-center rounded-full border border-white/10", e.kind === "status" && isStatus(e.new) ? STATUS_STYLE[e.new].className : "text-neutral-400")}>
            <Icon size={14} />
          </span>
        </span>
      </span>
      <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
        <Avatar author={e} size={20} />
        <Name author={e} />
        {what(e)}
        <Dot />
        <Ago ms={e.created} />
      </p>
    </div>
  );
}

function VoteRow({ post, onChange, canDelete }: { post: PostSummary; onChange: (p: PostSummary) => void; canDelete: boolean }) {
  const { toggle, locked, busy } = useVote(post, onChange);
  return (
    <div className="mt-6 flex flex-wrap items-center gap-3">
      <Button className={SQUARE} onClick={toggle} disabled={locked || busy} variant={post.voted ? "secondary" : "primary"} aria-pressed={post.voted} sound>
        <ThumbsUp size={15} aria-hidden className={cn(post.voted && "fill-current text-focus")} />
        {post.voted ? "Voted" : "Vote for this"}
      </Button>
      <span className="text-[14px] tabular-nums text-neutral-300" aria-live="polite">
        {votedLine(post.votes)}
      </span>
      <div className="ml-auto flex items-center gap-1">
        {canDelete && (
          <DeleteButton
            onDelete={async () => {
              await api.remove(post.id);
              toast.success("Post deleted.");
              go("/");
            }}
            labels={{ delete: "Delete post" }}
            className={SQUARE}
          />
        )}
        <CopyButton value={() => location.href} showLabel labels={{ copy: "Copy link", copied: "Copied" }} className={SQUARE} />
      </div>
    </div>
  );
}

function CommentItem({ comment: c, files, canReply, admin, postId, onChange }: { comment: Comment; files: FileInfo[]; canReply: boolean; admin: boolean; postId: number; onChange: () => void }) {
  const [replying, setReplying] = useState(false);
  return (
    <div className="flex gap-3">
      <Avatar author={c} />
      <div className="min-w-0 flex-1">
        <div className={cn(CARD, "px-4 py-3", c.admin && "border-focus/25")}>
          <p className="flex flex-wrap items-center gap-2 text-[13px] text-neutral-400">
            <Name author={c} />
            <Dot />
            <Ago ms={c.created} />
          </p>
          <Prose text={c.body} className="mt-1.5 leading-relaxed text-neutral-200" />
          <Attachments files={files} />
        </div>
        <div className="mt-1 flex items-center gap-1">
          {canReply && !replying && (
            <Button className={SQUARE} variant="ghost" size="sm" onClick={() => setReplying(true)}>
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
              className={SQUARE}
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
  const attach = (list: FileList) => setFiles(addFiles(files, list));

  return (
    <DropZone onFiles={attach} disabled={busy}>
      <form onSubmit={submit} className="grid gap-3">
        {/* Ctrl+Enter (⌘+Enter on a Mac) posts, as in most comment boxes. */}
        <MarkdownEditor
          value={body}
          onChange={setBody}
          label={parent ? "Your reply" : "Your comment"}
          placeholder={parent ? "Write a reply" : "Leave a comment"}
          rows={parent ? 2 : 3}
          maxLength={LIMITS.comment}
          autoFocus={!!parent}
          disabled={busy}
          onSubmit={() => void submit()}
          onCancel={onCancel}
          onImages={attach}
        />
        <FilePicker files={files} onChange={setFiles} disabled={busy} />
        <div className="flex flex-wrap items-center gap-3">
          <PostingAs name={name} admin={admin} />
          <div className="ml-auto flex gap-2">
            {onCancel && (
              <Button className={SQUARE} type="button" variant="ghost" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            )}
            <Button className={SQUARE} type="submit" size="sm" disabled={!body.trim() || busy}>
              {busy ? "Posting…" : parent ? "Reply" : "Comment"}
            </Button>
          </div>
        </div>
      </form>
    </DropZone>
  );
}

/** Axiom's controls for a post: its status (which also places it on the roadmap), and delete. */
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
    <section aria-label="Moderation" className={cn(CARD, "grid gap-3 p-4")}>
      <p className={cn(LABEL, "flex items-center gap-2")}>
        <Shield size={14} aria-hidden />
        Moderation
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[14px] text-neutral-300">Status</span>
        <DropdownMenu sound>
          <DropdownMenuTrigger>
            <Button className={SQUARE} variant="secondary" size="sm">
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
              <input value={dup} onChange={(e) => setDup(e.target.value.replace(/\D/g, ""))} inputMode="numeric" className={cn(FIELD, "h-8 w-20 py-1 tabular-nums")} aria-label="The original post's number" />
            </label>
            <Button className={SQUARE} type="submit" variant="ghost" size="sm">
              Save
            </Button>
          </form>
        )}
        <div className="ml-auto">
          <DeleteButton
            onDelete={async () => {
              await api.remove(post.id);
              toast.success("Post deleted.");
              go("/");
            }}
            labels={{ delete: "Delete post" }}
            className={SQUARE}
          />
        </div>
      </div>
      <p className="text-[13px] text-neutral-400">Planned, In progress and Completed put it on the roadmap. Completed, Rejected and Duplicate lock voting and replies.</p>
    </section>
  );
}
