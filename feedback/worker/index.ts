// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The feedback board's API (feedback.useaxiom.app/api/*). Everything else on
 * the site is the page's static files, served by Workers' assets before this
 * code runs. Posts, comments and votes are in D1, attachments in R2.
 *
 * Nobody has an account. Each browser sends a random id it keeps
 * (X-Feedback-Id); the database keeps only its hash, which picks the person's
 * two-word name (shared/names.ts) and makes a vote count once. The maintainer
 * signs in at /admin (worker/auth.ts) and then writes, votes and moderates
 * as Axiom.
 */
import { hashId } from "../shared/names";
import { LIMITS, isImage, isLocked, isStatus } from "../shared/types";
import { handleAgent } from "./agent";
import { adminCookie, clearCookie, isAdmin, passwordMatches } from "./auth";
import { ADMIN, HttpError, SUMMARY, json, readPost, summary, type Env, type PostRow } from "./common";
import { changePost, cleanText, insertComment, insertPost, statusOf, uploads, type PostChange } from "./writes";

export type { Env };


type Ctx = { req: Request; env: Env; admin: boolean; me: string | null; ip: string };

async function context(req: Request, env: Env): Promise<Ctx> {
  const admin = await isAdmin(req.headers.get("Cookie"), env.ADMIN_PASSWORD);
  const id = req.headers.get("X-Feedback-Id");
  const me = admin ? ADMIN : id && /^[\w-]{16,64}$/.test(id) ? await hashId(id) : null;
  return { req, env, admin, me, ip: req.headers.get("CF-Connecting-IP") ?? "local" };
}

const needMe = (c: Ctx): string => {
  if (!c.me) throw new HttpError(400, "Your browser didn't send its feedback id. Reload the page and try again.");
  return c.me;
};
const needAdmin = (c: Ctx) => {
  if (!c.admin) throw new HttpError(403, "Only Axiom can do that.");
};

// Classrooms share one address, so the write limit is generous; it's there to stop a flood, not a class.
async function slowDown(limiter: RateLimit | undefined, key: string) {
  if (limiter && !(await limiter.limit({ key })).success) throw new HttpError(429, "That's a lot at once. Wait a minute and try again.");
}


async function readForm(req: Request): Promise<FormData> {
  try {
    return await req.formData();
  } catch {
    throw new HttpError(400, "That request couldn't be read. Try again.");
  }
}



const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/**
 * Turnstile's check on a new post (only posts: comments and votes are a click away from the page that
 * already passed it). The page sends the widget's token as `cf-turnstile-response`; Cloudflare says
 * whether it's real, unused and under five minutes old. Axiom skips it. Without a secret key, posting
 * stops rather than going unchecked.
 */
async function verifyHuman(c: Ctx, form: FormData) {
  if (c.admin) return;
  const secret = c.env.TURNSTILE_SECRET_KEY;
  if (!secret) throw new HttpError(503, "Posting is switched off for a moment. Try again later.");
  const token = form.get("cf-turnstile-response");
  if (typeof token !== "string" || !token || token.length > 2048) throw new HttpError(400, "Wait for the check above the Post button to finish, then post again.");
  const body = new FormData();
  body.set("secret", secret);
  body.set("response", token);
  if (c.ip !== "local") body.set("remoteip", c.ip);
  const outcome = await fetch(SITEVERIFY, { method: "POST", body })
    .then((r) => r.json<{ success?: boolean }>())
    .catch(() => ({ success: false }));
  if (!outcome.success) throw new HttpError(403, "The check that you're a person didn't pass. Try posting again.");
}

async function listPosts(c: Ctx) {
  // shortcut: the whole board in one response, sorted and filtered in the page; page it on the server past a few thousand posts.
  const { results } = await c.env.DB.prepare(SUMMARY(false)).bind(c.me ?? "").all<PostRow>();
  return json({ posts: results.map(summary) });
}

async function getPost(c: Ctx, id: number) {
  const page = await readPost(c.env.DB, id, c.me ?? "");
  if (!page) throw new HttpError(404, "That request doesn't exist, or it was removed.");
  return json(page);
}

async function createPost(c: Ctx) {
  await slowDown(c.env.WRITES, c.ip);
  const author = needMe(c);
  const form = await readForm(c.req);
  const wanted = form.get("status");
  const files = uploads(form);
  // The cheap checks first, so a typo doesn't use up Turnstile's one-time token.
  const post = { title: form.get("title"), body: form.get("body"), author, status: c.admin && isStatus(wanted) ? wanted : ("open" as const) };
  cleanText(post.title, LIMITS.title, "the title");
  cleanText(post.body ?? "", [0, LIMITS.body], "the description");
  await verifyHuman(c, form);
  return json({ id: await insertPost(c.env, post, files) }, 201);
}


async function vote(c: Ctx, id: number) {
  await slowDown(c.env.WRITES, c.ip);
  const me = needMe(c);
  if (isLocked(await statusOf(c.env, id))) throw new HttpError(409, "This request is closed, so it can't take votes.");
  const { DB } = c.env;
  const removed = (await DB.prepare("DELETE FROM votes WHERE post_id = ? AND voter = ?").bind(id, me).run()).meta.changes > 0;
  if (!removed) await DB.prepare("INSERT OR IGNORE INTO votes (post_id, voter, created) VALUES (?, ?, ?)").bind(id, me, Date.now()).run();
  const n = await DB.prepare("SELECT COUNT(*) AS n FROM votes WHERE post_id = ?").bind(id).first<{ n: number }>();
  return json({ votes: n!.n, voted: !removed });
}

async function addComment(c: Ctx, postId: number) {
  await slowDown(c.env.WRITES, c.ip);
  const author = needMe(c);
  const form = await readForm(c.req);
  const id = await insertComment(c.env, { postId, parent: Number(form.get("parent")) || null, author, body: form.get("body") }, uploads(form));
  return json({ id }, 201);
}

async function updatePost(c: Ctx, id: number) {
  needAdmin(c);
  const { title, status, dupOf, pos } = (await c.req.json().catch(() => ({}))) as PostChange;
  await changePost(c.env, id, { title, status, dupOf, pos });
  return json({ ok: true });
}

/** Deletes the R2 objects behind the file rows a query finds; the rows go with their post or comment. */
async function dropFiles(env: Env, sql: string, id: number) {
  const { results } = await env.DB.prepare(sql).bind(id).all<{ key: string }>();
  if (results.length) await env.FILES.delete(results.map((r) => r.key));
}

async function deletePost(c: Ctx, id: number) {
  needAdmin(c);
  await dropFiles(c.env, "SELECT key FROM files WHERE post_id = ?", id);
  await c.env.DB.prepare("DELETE FROM posts WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function deleteComment(c: Ctx, id: number) {
  needAdmin(c);
  await dropFiles(c.env, "SELECT key FROM files WHERE comment_id IN (SELECT id FROM comments WHERE id = ?1 OR parent_id = ?1)", id);
  await c.env.DB.prepare("DELETE FROM comments WHERE id = ?").bind(id).run();
  return json({ ok: true });
}

async function getFile(c: Ctx, key: string) {
  const row = await c.env.DB.prepare("SELECT name, type FROM files WHERE key = ?").bind(key).first<{ name: string; type: string }>();
  const obj = row && (await c.env.FILES.get(key));
  if (!row || !obj) throw new HttpError(404, "That file was removed.");
  return new Response(obj.body, {
    headers: {
      "Content-Type": row.type,
      // Only pictures show in the page; anything else downloads, and nothing served here can run script.
      "Content-Disposition": `${isImage(row.type) ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.name)}`,
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
      ETag: obj.httpEtag,
    },
  });
}

async function login(c: Ctx) {
  await slowDown(c.env.LOGINS, c.ip);
  const { password } = (await c.req.json().catch(() => ({}))) as { password?: unknown };
  const secret = c.env.ADMIN_PASSWORD;
  if (!secret || typeof password !== "string" || !(await passwordMatches(password, secret))) throw new HttpError(401, "That password isn't right.");
  return json({ admin: true }, 200, { "Set-Cookie": await adminCookie(secret) });
}

async function route(c: Ctx, method: string, path: string): Promise<Response | null> {
  let m: RegExpExecArray | null;
  if (path === "/api/me" && method === "GET") return json({ admin: c.admin, turnstile: c.env.TURNSTILE_SITE_KEY ?? null });
  if (path === "/api/posts") return method === "GET" ? listPosts(c) : method === "POST" ? createPost(c) : null;
  if ((m = /^\/api\/posts\/(\d+)$/.exec(path))) {
    const id = Number(m[1]);
    return method === "GET" ? getPost(c, id) : method === "PATCH" ? updatePost(c, id) : method === "DELETE" ? deletePost(c, id) : null;
  }
  if ((m = /^\/api\/posts\/(\d+)\/vote$/.exec(path)) && method === "POST") return vote(c, Number(m[1]));
  if ((m = /^\/api\/posts\/(\d+)\/comments$/.exec(path)) && method === "POST") return addComment(c, Number(m[1]));
  if ((m = /^\/api\/comments\/(\d+)$/.exec(path)) && method === "DELETE") return deleteComment(c, Number(m[1]));
  if ((m = /^\/api\/files\/([\w-]{36})$/.exec(path)) && method === "GET") return getFile(c, m[1]!);
  if (path === "/api/admin/login" && method === "POST") return login(c);
  if (path === "/api/admin/logout" && method === "POST") return json({ admin: false }, 200, { "Set-Cookie": clearCookie });
  return null;
}

export default {
  async fetch(req, env) {
    try {
      const path = new URL(req.url).pathname.replace(/\/+$/, "");
      if (path === "/mcp" || path.startsWith("/api/agent/")) return await handleAgent(req, env, path);
      const c = await context(req, env);
      return (await route(c, req.method, path)) ?? json({ error: "Not found." }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something went wrong on our side. Try again." }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
