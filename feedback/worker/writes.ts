// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Every change to a post or comment, in one place: the board's API (index.ts)
 * calls these after it has read the form and checked who's asking, and the
 * agent API (agent.ts) calls them as Axiom. So a title is checked the same
 * way, a reply joins the same thread and a move lands in the same place,
 * whoever makes it.
 */
import { column, posBetween } from "../shared/rank";
import { LIMITS, fileType, isLocked, isStatus, type Status } from "../shared/types";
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

export async function statusOf(env: Env, id: number): Promise<Status> {
  const p = await env.DB.prepare("SELECT status FROM posts WHERE id = ?").bind(id).first<{ status: string }>();
  if (!p) throw new HttpError(404, `Request #${id} doesn't exist, or it was removed.`);
  return isStatus(p.status) ? p.status : "open";
}

/** A new post at the top of its status's column. `author` is a hashed browser id, or ADMIN. Returns its id. */
export async function insertPost(env: Env, p: { title: unknown; body: unknown; author: string; status: Status }, files: Upload[] = []): Promise<number> {
  const title = cleanText(p.title, LIMITS.title, "the title");
  const body = cleanText(p.body ?? "", [0, LIMITS.body], "the description");
  const now = Date.now();
  return withFiles(env, files, async () => {
    const row = await env.DB.prepare(
      "INSERT INTO posts (title, body, author, status, status_at, pos, created) VALUES (?1, ?2, ?3, ?4, ?5, (SELECT COALESCE(MIN(pos), 1) - 1 FROM posts WHERE status = ?4), ?5) RETURNING id",
    )
      .bind(title, body, p.author, p.status, now)
      .first<{ id: number }>();
    return { postId: row!.id, commentId: null };
  });
}

/** A comment, or a reply (`parent`), on a post. Locked posts take only Axiom's. Returns its id. */
export async function insertComment(env: Env, c: { postId: number; parent: number | null; author: string; body: unknown }, files: Upload[] = []): Promise<number> {
  if (isLocked(await statusOf(env, c.postId)) && c.author !== ADMIN) throw new HttpError(409, "This request is closed, so it can't take replies.");
  const body = cleanText(c.body, [1, LIMITS.comment], "the comment");
  let parent = c.parent;
  if (parent) {
    const p = await env.DB.prepare("SELECT id, parent_id FROM comments WHERE id = ? AND post_id = ?").bind(parent, c.postId).first<{ id: number; parent_id: number | null }>();
    if (!p) throw new HttpError(400, `Comment #${parent} isn't on request #${c.postId}, or it was removed.`);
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
  status?: unknown;
  /** The original, for a duplicate; null clears it. */
  dupOf?: unknown;
  /** A raw place in the column (the roadmap's drag sends this). */
  pos?: unknown;
  /** Or a 1-based position in the column, which agents find easier. */
  position?: unknown;
};

/** Axiom's changes to a post: its title, status (and so its roadmap column), the original it duplicates, and its place. */
export async function changePost(env: Env, id: number, b: PostChange): Promise<void> {
  const current = await statusOf(env, id);
  const sets: string[] = [];
  const args: unknown[] = [];
  const set = (sql: string, ...v: unknown[]) => (sets.push(sql), args.push(...v));
  if (b.title !== undefined) set("title = ?", cleanText(b.title, LIMITS.title, "the title"));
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
    // Moved without a place: the top of its new column.
    if (pos === undefined) set("pos = (SELECT COALESCE(MIN(pos), 1) - 1 FROM posts WHERE status = ?)", status);
    if (current === "duplicate") set("dup_of = NULL");
  }
  if (b.dupOf !== undefined && status === "duplicate") {
    const dup = b.dupOf === null ? null : Number(b.dupOf);
    if (dup !== null && (!Number.isInteger(dup) || dup === id || !(await env.DB.prepare("SELECT 1 FROM posts WHERE id = ?").bind(dup).first())))
      throw new HttpError(400, "There's no other request with that number.");
    set("dup_of = ?", dup);
  }
  if (pos !== undefined) set("pos = ?", pos);
  if (sets.length) await env.DB.prepare(`UPDATE posts SET ${sets.join(", ")} WHERE id = ?`).bind(...args, id).run();
}
