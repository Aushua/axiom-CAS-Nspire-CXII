// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Every change to a post or comment, in one place: the board's API (index.ts)
 * calls these after it has read the form and worked out who's asking, and the
 * agent API (agent.ts) calls them as Axiom. So a title is checked the same
 * way, a reply joins the same thread, a move lands in the same place and a
 * change shows in the post's history, whoever makes it.
 */
import { column, posBetween } from "../shared/rank";
import { LIMITS, ROADMAP, fileType, isLocked, isStatus, isTag, type PostEvent, type Status, type Tag } from "../shared/types";
import { ADMIN, HttpError, SUMMARY, summary, type Env, type PostRow } from "./common";

/** Text from a form or an agent, trimmed, refused when it's outside [min, max] characters. */
export function cleanText(value: unknown, [min, max]: readonly [number, number], what: string): string {
  const s = typeof value === "string" ? value.trim().replace(/\r\n/g, "\n") : "";
  if (s.length < min) throw new HttpError(400, min <= 1 ? `Write ${what} first.` : `Give ${what} at least ${min} characters.`);
  if (s.length > max) throw new HttpError(400, `Keep ${what} under ${max} characters.`);
  return s;
}

export type Upload = { file: File; name: string; type: string };

/** A form's attachments, checked: how many, how big, and only the types in FILE_TYPES. */
export function uploads(form: FormData): Upload[] {
  const files = form.getAll("files").filter((f): f is File => typeof f !== "string" && f.size > 0);
  if (files.length > LIMITS.files) throw new HttpError(400, `Attach at most ${LIMITS.files} files.`);
  return files.map((file) => {
    const name = file.name.replace(/^.*[\\/]/, "").slice(-120) || "file";
    const type = fileType(name);
    if (!type) throw new HttpError(400, `${name} can't be attached. Images, PDF, text, .py, .tns and .axiom files can.`);
    if (file.size > LIMITS.fileBytes) throw new HttpError(400, `${name} is over ${LIMITS.fileBytes / 1024 / 1024} MB.`);
    return { file, name, type };
  });
}

/**
 * Stores the attachments, then runs `insert` (which writes the post or comment and returns its ids)
 * and records them against it. If the database fails, the stored files are deleted again.
 */
async function withFiles(env: Env, files: Upload[], insert: () => Promise<{ postId: number; commentId: number | null }>): Promise<number> {
  const keys = await Promise.all(
    files.map(async (f) => {
      const key = crypto.randomUUID();
      await env.FILES.put(key, f.file.stream(), { httpMetadata: { contentType: f.type } });
      return key;
    }),
  );
  try {
    const { postId, commentId } = await insert();
    if (files.length)
      await env.DB.batch(
        files.map((f, i) =>
          env.DB.prepare("INSERT INTO files (key, post_id, comment_id, name, type, size) VALUES (?, ?, ?, ?, ?, ?)").bind(keys[i], postId, commentId, f.name, f.type, f.file.size),
        ),
      );
    return commentId ?? postId;
  } catch (e) {
    if (keys.length) await env.FILES.delete(keys);
    throw e;
  }
}

type PostRecord = { title: string; body: string; tag: string; status: Status; author: string };

async function readRecord(env: Env, id: number): Promise<PostRecord> {
  const p = await env.DB.prepare("SELECT title, body, tag, status, author FROM posts WHERE id = ?").bind(id).first<PostRecord>();
  if (!p) throw new HttpError(404, `Post #${id} doesn't exist, or it was removed.`);
  return { ...p, status: isStatus(p.status) ? p.status : "open" };
}

export const statusOf = async (env: Env, id: number): Promise<Status> => (await readRecord(env, id)).status;

export function cleanTag(value: unknown): Tag {
  if (!isTag(value)) throw new HttpError(400, "Pick what kind of post this is: bug, feature or question.");
  return value;
}

/**
 * A new post at the top of its status's column, with its author's vote already on it (as Reddit
 * starts a post at one). `author` is a hashed browser id, or ADMIN. Returns its id.
 */
export async function insertPost(env: Env, p: { title: unknown; body: unknown; tag: unknown; author: string; status: Status }, files: Upload[] = []): Promise<number> {
  const title = cleanText(p.title, LIMITS.title, "the title");
  const body = cleanText(p.body ?? "", [0, LIMITS.body], "the description");
  const tag = cleanTag(p.tag);
  const now = Date.now();
  return withFiles(env, files, async () => {
    const row = await env.DB.prepare(
      "INSERT INTO posts (title, body, tag, author, status, status_at, pos, created) VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COALESCE(MIN(pos), 1) - 1 FROM posts WHERE status = ?5), ?6) RETURNING id",
    )
      .bind(title, body, tag, p.author, p.status, now)
      .first<{ id: number }>();
    await env.DB.prepare("INSERT INTO votes (post_id, voter, created) VALUES (?, ?, ?)").bind(row!.id, p.author, now).run();
    return { postId: row!.id, commentId: null };
  });
}

/** A comment, or a reply (`parent`), on a post. Locked posts take only Axiom's. Returns its id. */
export async function insertComment(env: Env, c: { postId: number; parent: number | null; author: string; body: unknown }, files: Upload[] = []): Promise<number> {
  if (isLocked(await statusOf(env, c.postId)) && c.author !== ADMIN) throw new HttpError(409, "This post is closed, so it can't take replies.");
  const body = cleanText(c.body, [1, LIMITS.comment], "the comment");
  let parent = c.parent;
  if (parent) {
    const p = await env.DB.prepare("SELECT id, parent_id FROM comments WHERE id = ? AND post_id = ?").bind(parent, c.postId).first<{ id: number; parent_id: number | null }>();
    if (!p) throw new HttpError(400, `Comment #${parent} isn't on post #${c.postId}, or it was removed.`);
    // One level of replies: a reply to a reply joins its thread.
    parent = p.parent_id ?? p.id;
  }
  return withFiles(env, files, async () => {
    const row = await env.DB.prepare("INSERT INTO comments (post_id, parent_id, author, body, created) VALUES (?, ?, ?, ?, ?) RETURNING id")
      .bind(c.postId, parent, c.author, body, Date.now())
      .first<{ id: number }>();
    return { postId: c.postId, commentId: row!.id };
  });
}

export type PostChange = {
  title?: unknown;
  body?: unknown;
  tag?: unknown;
  status?: unknown;
  /** The original, for a duplicate; null clears it. */
  dupOf?: unknown;
  /** A raw place in the column (the roadmap's drag sends this). */
  pos?: unknown;
  /** Or a 1-based position in the column, which agents find easier. */
  position?: unknown;
};

type Change = { kind: PostEvent["kind"]; old: string | null; new: string | null };
type LastEvent = { id: number; actor: string; kind: string; old: string | null; created: number };

/** How long a second change of the same thing by the same person folds into the first. */
export const FOLD_MS = 5 * 60_000;

/**
 * How a change joins the post's history: a new entry, or folded into the same person's change of the
 * same thing a moment ago (Open → Planned, then Planned → In progress, reads Open → In progress; five
 * description edits read as one), and gone if it lands back where it started. Pure, tested.
 */
export function foldEvent(last: LastEvent | undefined, actor: string, c: Change, now: number): { op: "insert" } | { op: "update"; id: number } | { op: "delete"; id: number } {
  if (!last || last.actor !== actor || last.kind !== c.kind || now - last.created > FOLD_MS) return { op: "insert" };
  return c.kind !== "body" && last.old === c.new ? { op: "delete", id: last.id } : { op: "update", id: last.id };
}

/** The statements that write `changes` into the post's history. */
async function history(env: Env, postId: number, actor: string, changes: Change[]): Promise<D1PreparedStatement[]> {
  if (!changes.length) return [];
  const now = Date.now();
  const { results } = await env.DB.prepare("SELECT id, actor, kind, old, created FROM events WHERE id IN (SELECT MAX(id) FROM events WHERE post_id = ? GROUP BY kind)")
    .bind(postId)
    .all<LastEvent>();
  return changes.map((c) => {
    const f = foldEvent(results.find((r) => r.kind === c.kind), actor, c, now);
    if (f.op === "delete") return env.DB.prepare("DELETE FROM events WHERE id = ?").bind(f.id);
    if (f.op === "update") return env.DB.prepare("UPDATE events SET new = ?, created = ? WHERE id = ?").bind(c.new, now, f.id);
    return env.DB.prepare("INSERT INTO events (post_id, actor, kind, old, new, created) VALUES (?, ?, ?, ?, ?, ?)").bind(postId, actor, c.kind, c.old, c.new, now);
  });
}

/**
 * A change to a post, by `actor` (a hashed browser id, or ADMIN). Its author can change its title,
 * description and tag until it's closed; Axiom can change those and its status (and so its roadmap
 * column), the original it duplicates, and its place. Each change of status, title, description or
 * tag goes into its history.
 */
export async function changePost(env: Env, id: number, actor: string, b: PostChange): Promise<void> {
  const cur = await readRecord(env, id);
  const current = cur.status;
  if (actor !== ADMIN) {
    if (cur.author !== actor) throw new HttpError(403, "Only the person who wrote this post can change it.");
    if ([b.status, b.dupOf, b.pos, b.position].some((v) => v !== undefined)) throw new HttpError(403, "Only Axiom can change a post's status or place.");
    if (isLocked(current)) throw new HttpError(409, "This post is closed, so it can't be changed.");
  }
  const sets: string[] = [];
  const args: unknown[] = [];
  const changes: Change[] = [];
  const set = (sql: string, ...v: unknown[]) => (sets.push(sql), args.push(...v));
  if (b.title !== undefined) {
    const title = cleanText(b.title, LIMITS.title, "the title");
    if (title !== cur.title) set("title = ?", title), changes.push({ kind: "title", old: cur.title, new: title });
  }
  if (b.body !== undefined) {
    const body = cleanText(b.body, [0, LIMITS.body], "the description");
    if (body !== cur.body) set("body = ?", body), changes.push({ kind: "body", old: null, new: null });
  }
  if (b.tag !== undefined) {
    const tag = cleanTag(b.tag);
    if (tag !== cur.tag) set("tag = ?", tag), changes.push({ kind: "tag", old: cur.tag, new: tag });
  }
  const status = b.status === undefined ? current : b.status;
  if (!isStatus(status)) throw new HttpError(400, "That isn't a status: use open, review, planned, started, completed, rejected or duplicate.");
  let pos: number | undefined;
  if (b.pos !== undefined) {
    if (typeof b.pos !== "number" || !Number.isFinite(b.pos)) throw new HttpError(400, "That isn't a place in the column.");
    pos = b.pos;
  } else if (b.position !== undefined) {
    const at = Number(b.position);
    if (!Number.isInteger(at) || at < 1) throw new HttpError(400, "A position counts from 1, the top of the column.");
    const { results } = await env.DB.prepare(SUMMARY(false)).bind("").all<PostRow>();
    const rest = column(results.map(summary), status).filter((p) => p.id !== id);
    const i = Math.min(at, rest.length + 1) - 1;
    pos = posBetween(rest[i - 1]?.pos, rest[i]?.pos);
  }
  if (status !== current) {
    set("status = ?", status);
    set("status_at = ?", Date.now());
    changes.push({ kind: "status", old: current, new: status });
    // Moved without a place: the top of its new column.
    if (pos === undefined) set("pos = (SELECT COALESCE(MIN(pos), 1) - 1 FROM posts WHERE status = ?)", status);
    if (current === "duplicate") set("dup_of = NULL");
  }
  if (b.dupOf !== undefined && status === "duplicate") {
    const dup = b.dupOf === null ? null : Number(b.dupOf);
    if (dup !== null && (!Number.isInteger(dup) || dup === id || !(await env.DB.prepare("SELECT 1 FROM posts WHERE id = ?").bind(dup).first())))
      throw new HttpError(400, "There's no other post with that number.");
    set("dup_of = ?", dup);
  }
  if (pos !== undefined) set("pos = ?", pos);
  if (sets.length) await env.DB.batch([env.DB.prepare(`UPDATE posts SET ${sets.join(", ")} WHERE id = ?`).bind(...args, id), ...(await history(env, id, actor, changes))]);
}

/** Deletes the R2 objects behind the file rows a query finds; the rows go with their post or comment. */
export async function dropFiles(env: Env, sql: string, id: number) {
  const { results } = await env.DB.prepare(sql).bind(id).all<{ key: string }>();
  if (results.length) await env.FILES.delete(results.map((r) => r.key));
}

/**
 * Deletes a post for good: its row, and with it (ON DELETE CASCADE) its comments, votes, history and
 * file rows, after the files themselves. Axiom can delete any post; its author only until Axiom has
 * taken it up (on the roadmap, or closed). Its number is never given to another post.
 */
export async function removePost(env: Env, id: number, actor: string): Promise<void> {
  const cur = await readRecord(env, id);
  if (actor !== ADMIN) {
    if (cur.author !== actor) throw new HttpError(403, "Only the person who wrote this post, or Axiom, can delete it.");
    if (isLocked(cur.status) || ROADMAP.includes(cur.status)) throw new HttpError(409, "Axiom has taken this post up, so it can't be deleted now. Say why in a comment instead.");
  }
  await dropFiles(env, "SELECT key FROM files WHERE post_id = ?", id);
  await env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
}
