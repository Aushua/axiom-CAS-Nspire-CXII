// SPDX-License-Identifier: GPL-3.0-or-later
/** What the board's API (index.ts) and the agent API (agent.ts) share: the bindings, errors, and reading posts. */
import { ADMIN_NAME, nameOf } from "../shared/names";
import { isStatus, isTag, type Author, type Comment, type FileInfo, type PostEvent, type PostPage, type PostSummary } from "../shared/types";

export interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  /** `wrangler secret put ADMIN_PASSWORD`. Without it, nobody can sign in. */
  ADMIN_PASSWORD?: string;
  /** Posts, comments and votes per address per minute. */
  WRITES?: RateLimit;
  /** Sign-in attempts per address per minute (and failed agent tokens). */
  LOGINS?: RateLimit;
  /** Turnstile's site key (public; the page asks for it through /api/me) and secret key, both `wrangler secret put`. */
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  /** The bearer token for the agent API (agent.ts). Without it, the agent API answers nobody. */
  AGENT_TOKEN?: string;
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(data, { status, headers: { "Cache-Control": "no-store", ...headers } });

/** The maintainer's rows in `author` and `voter`. */
export const ADMIN = "axiom";
export const authorOf = (hash: string): Author => (hash === ADMIN ? { name: ADMIN_NAME, admin: true } : { name: nameOf(hash), admin: false });

export const SUMMARY = (body: boolean) => `
  SELECT p.id, p.title, p.tag, substr(p.body, 1, 280) AS excerpt, ${body ? "p.body," : ""} p.author, p.status, p.status_at, p.dup_of, p.pos, p.created,
    (SELECT COUNT(*) FROM votes v WHERE v.post_id = p.id) AS votes,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comments,
    EXISTS (SELECT 1 FROM votes v WHERE v.post_id = p.id AND v.voter = ?1) AS voted,
    p.author = ?1 AS mine
  FROM posts p`;

export type PostRow = {
  id: number;
  title: string;
  tag: string;
  excerpt: string;
  body?: string;
  author: string;
  status: string;
  status_at: number | null;
  dup_of: number | null;
  pos: number;
  created: number;
  votes: number;
  comments: number;
  voted: number;
  mine: number;
};

export const summary = (r: PostRow): PostSummary => ({
  id: r.id,
  title: r.title,
  tag: isTag(r.tag) ? r.tag : "feature",
  excerpt: r.excerpt,
  ...authorOf(r.author),
  status: isStatus(r.status) ? r.status : "open",
  statusAt: r.status_at,
  dupOf: r.dup_of,
  pos: r.pos,
  created: r.created,
  votes: r.votes,
  comments: r.comments,
  voted: !!r.voted,
  mine: !!r.mine,
});

export const eventOf = (r: Record<string, unknown>): PostEvent => ({
  id: r.id as number,
  kind: r.kind as PostEvent["kind"],
  old: r.old as string | null,
  new: r.new as string | null,
  created: r.created as number,
  ...authorOf(r.actor as string),
});

/** One post with its body, files and comments, or null; `me` (a hashed id) fills in `voted`. */
export async function readPost(DB: D1Database, id: number, me: string): Promise<PostPage | null> {
  const row = await DB.prepare(`${SUMMARY(true)} WHERE p.id = ?2`).bind(me, id).first<PostRow>();
  if (!row) return null;
  const [comments, files, dup, events] = await DB.batch<Record<string, unknown>>([
    DB.prepare("SELECT id, parent_id, author, body, created FROM comments WHERE post_id = ? ORDER BY created").bind(id),
    DB.prepare("SELECT key, name, type, size, comment_id FROM files WHERE post_id = ? ORDER BY rowid").bind(id),
    DB.prepare("SELECT title FROM posts WHERE id = ?").bind(row.dup_of ?? 0),
    DB.prepare("SELECT id, actor, kind, old, new, created FROM events WHERE post_id = ? ORDER BY id").bind(id),
  ]);
  const page: PostPage = {
    post: {
      ...summary(row),
      body: row.body ?? "",
      files: files!.results.map((f): FileInfo => ({ key: f.key as string, name: f.name as string, type: f.type as string, size: f.size as number, commentId: f.comment_id as number | null })),
    },
    comments: comments!.results.map(
      (r): Comment => ({ id: r.id as number, parentId: r.parent_id as number | null, body: r.body as string, created: r.created as number, ...authorOf(r.author as string) }),
    ),
    events: events!.results.map(eventOf),
    dupTitle: (dup!.results[0]?.title as string | undefined) ?? null,
  };
  return page;
}
