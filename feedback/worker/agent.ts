// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The agent API: everything on the board for the maintainer's own AI agents
 * and scripts, to read and to act on as Axiom (comment and reply, make posts,
 * edit and tag them, set their status and roadmap place, delete them). One token (the
 * AGENT_TOKEN secret, sent as `Authorization: Bearer …`) opens two doors:
 *
 * - /mcp, a Model Context Protocol server (Streamable HTTP, answering each
 *   request with plain JSON and keeping no session), for Claude Code, Claude
 *   Desktop, Cursor and the like;
 * - /api/agent/… (the same reads and writes as plain JSON), for curl and scripts.
 *
 * Writes go through writes.ts, the same checks the site's own forms pass.
 * Names are the same pseudonyms the board shows; no browser id or hash ever
 * leaves the database. delete_post is the one tool that can't be undone.
 */
import { SORTS, column, rank, type Sort } from "../shared/rank";
import { ROADMAP, STATUSES, STATUS_LABEL, TAGS, TAG_LABEL, isLocked, isStatus, isTag, type PostSummary } from "../shared/types";
import { passwordMatches } from "./auth";
import { ADMIN, HttpError, SUMMARY, authorOf, eventOf, json, summary, type Env, type PostRow } from "./common";
import { changePost, insertComment, insertPost, removePost } from "./writes";

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

type FileOut = { name: string; type: string; size: number; url: string };
type CommentOut = { id: number; author: string; byAxiom: boolean; body: string; created: string | null; files: FileOut[]; replies: CommentOut[] };
type HistoryOut = { change: string; by: string; byAxiom: boolean; from: string | null; to: string | null; at: string | null };
type PostOut = ReturnType<typeof shape> & { body: string; files: FileOut[]; comments: CommentOut[]; history: HistoryOut[]; duplicateOf: { id: number; title: string } | null };

/** A post without its discussion, history and attachments, for lists: their counts instead. */
const brief = ({ comments: _, history: __, files, ...p }: PostOut) => ({ ...p, fileCount: files.length });

/** A post as an agent reads it: dates as ISO strings, the status spelled out, what it means, and where it lives. */
function shape(p: PostSummary, origin: string) {
  return {
    id: p.id,
    title: p.title,
    tag: p.tag,
    tagLabel: TAG_LABEL[p.tag],
    author: p.name,
    byAxiom: p.admin,
    status: p.status,
    statusLabel: STATUS_LABEL[p.status],
    locked: isLocked(p.status),
    roadmapColumn: ROADMAP.includes(p.status) ? STATUS_LABEL[p.status] : null,
    votes: p.votes,
    commentCount: p.comments,
    created: iso(p.created),
    statusChanged: iso(p.statusAt),
    url: `${origin}/posts/${p.id}`,
  };
}

/**
 * The whole board, read once per call and shaped for agents.
 * shortcut: every tool reads every post, comment and file row; give each tool its own query past a few thousand posts.
 */
async function loadBoard(env: Env, origin: string) {
  const [postRows, commentRows, fileRows, eventRows] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare(SUMMARY(true)).bind(""),
    env.DB.prepare("SELECT id, post_id, parent_id, author, body, created FROM comments ORDER BY created"),
    env.DB.prepare("SELECT key, post_id, comment_id, name, type, size FROM files ORDER BY rowid"),
    env.DB.prepare("SELECT id, post_id, actor, kind, old, new, created FROM events ORDER BY created"),
  ]);
  const summaries = (postRows!.results as unknown as PostRow[]).map(summary);
  const fileOut = (f: Record<string, unknown>): FileOut => ({ name: f.name as string, type: f.type as string, size: f.size as number, url: `${origin}/api/files/${f.key as string}` });
  const filesOf = (postId: number, commentId: number | null) => fileRows!.results.filter((f) => f.post_id === postId && (f.comment_id ?? null) === commentId).map(fileOut);
  const comment = (r: Record<string, unknown>): CommentOut => {
    const a = authorOf(r.author as string);
    return { id: r.id as number, author: a.name, byAxiom: a.admin, body: r.body as string, created: iso(r.created as number), files: filesOf(r.post_id as number, r.id as number), replies: [] };
  };
  const bodies = new Map((postRows!.results as unknown as PostRow[]).map((r) => [r.id, r.body ?? ""]));
  const titles = new Map(summaries.map((p) => [p.id, p.title]));
  const full = new Map<number, PostOut>();
  for (const p of summaries) {
    const threads = commentRows!.results.filter((c) => c.post_id === p.id);
    const roots = threads.filter((c) => c.parent_id === null).map(comment);
    for (const root of roots) root.replies = threads.filter((c) => c.parent_id === root.id).map(comment);
    full.set(p.id, {
      ...shape(p, origin),
      body: bodies.get(p.id) ?? "",
      files: filesOf(p.id, null),
      comments: roots,
      history: eventRows!.results
        .filter((e) => e.post_id === p.id)
        .map(eventOf)
        .map((e) => ({ change: e.kind === "body" ? "description" : e.kind, by: e.name, byAxiom: e.admin, from: e.old, to: e.new, at: iso(e.created) })),
      duplicateOf: p.dupOf ? { id: p.dupOf, title: titles.get(p.dupOf) ?? "(deleted)" } : null,
    });
  }
  const searchText = new Map(summaries.map((p) => [p.id, [p.title, bodies.get(p.id), ...commentRows!.results.filter((c) => c.post_id === p.id).map((c) => c.body)].join("\n").toLowerCase()]));
  return { summaries, full, commentRows: commentRows!.results, fileCount: fileRows!.results.length, searchText, titles };
}

type Board = Awaited<ReturnType<typeof loadBoard>>;

const countsByStatus = (b: Board) => Object.fromEntries(STATUSES.map((s) => [s, b.summaries.filter((p) => p.status === s).length]));

const roadmap = (b: Board, detail: boolean) =>
  ROADMAP.map((s) => ({
    column: STATUS_LABEL[s],
    status: s,
    items: column(b.summaries, s).map((p, i) => {
      const f = b.full.get(p.id)!;
      return detail ? { position: i + 1, ...brief(f) } : { position: i + 1, id: p.id, title: p.title, votes: p.votes, url: f.url };
    }),
  }));

const STATUS_GUIDE = STATUSES.map((s) => ({ status: s, label: STATUS_LABEL[s], locked: isLocked(s), onRoadmap: ROADMAP.includes(s) }));

function exportBoard(b: Board) {
  return {
    generatedAt: new Date().toISOString(),
    statuses: STATUS_GUIDE,
    totals: { posts: b.summaries.length, comments: b.commentRows.length, votes: b.summaries.reduce((n, p) => n + p.votes, 0), files: b.fileCount },
    countsByStatus: countsByStatus(b),
    roadmap: roadmap(b, false),
    posts: rank(b.summaries, "recent").map((p) => b.full.get(p.id)!),
  };
}

const INSTRUCTIONS = `Axiom's feedback board (feedback.useaxiom.app). Students post bug reports, feature requests and general enquiries (each post's tag: bug, feature or question), vote and comment under generated two-word names; "Axiom" (byAxiom: true) is the maintainer. Descriptions and comments are Markdown.
Statuses: open, review (Under review), planned, started (In progress), completed, rejected, duplicate. The roadmap's columns are exactly planned, started and completed, so a post's status is its roadmap column; position orders a column. completed, rejected and duplicate are locked (no more votes or replies from students).
Read: start with board_overview, then list_posts to search or filter, get_post for one post's full text, discussion and history, get_roadmap for the columns, or export_board for everything at once.
Write: add_comment, create_post and update_post act as Axiom and are public at once, so write as the maintainer would. Changes of status, title, description or tag show in the post's history, signed Axiom. Setting a status moves a post on or off the roadmap; position places it within its column (1 is the top). delete_post removes a post and its whole discussion for good: only use it when asked.`;

type Args = Record<string, unknown>;
/** A tool reads (`run`, given the whole board) or acts as Axiom (`act`, which returns what changed). */
type Tool = {
  name: string;
  title: string;
  description: string;
  inputSchema: object;
  destructive?: boolean;
  run?: (args: Args, b: Board) => unknown;
  act?: (args: Args, env: Env, origin: string) => Promise<unknown>;
};

/** A post as it is after a change, for the agent to see the result. */
const postAfter = async (env: Env, origin: string, id: number) => (await loadBoard(env, origin)).full.get(id)!;

const TAG_FIELD = { type: "string", enum: TAGS, description: "bug (Bug report), feature (Feature request) or question (General enquiry)." };
const STATUS_FIELD = { type: "string", enum: STATUSES, description: "open, review (Under review), planned, started (In progress), completed, rejected or duplicate." };

const TOOLS: Tool[] = [
  {
    name: "board_overview",
    title: "Board overview",
    description: "Totals, how many posts have each status, the roadmap's columns with their items in order, the most-voted open posts, and the newest posts and comments.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: (_, b) => ({
      totals: exportBoard(b).totals,
      countsByStatus: countsByStatus(b),
      statuses: STATUS_GUIDE,
      roadmap: roadmap(b, false),
      mostVotedOpen: rank(b.summaries, "top").filter((p) => !isLocked(p.status)).slice(0, 10).map((p) => ({ id: p.id, title: p.title, tag: p.tag, votes: p.votes, status: p.status })),
      newestPosts: rank(b.summaries, "recent").slice(0, 10).map((p) => ({ id: p.id, title: p.title, tag: p.tag, status: p.status, created: iso(p.created) })),
      newestComments: [...b.commentRows]
        .reverse()
        .slice(0, 10)
        .map((c) => ({ postId: c.post_id, postTitle: b.titles.get(c.post_id as number), author: authorOf(c.author as string).name, body: String(c.body).slice(0, 280), created: iso(c.created as number) })),
    }),
  },
  {
    name: "list_posts",
    title: "List posts",
    description: "Posts with their full descriptions, filtered by status and/or a search (matched in titles, descriptions and comments), in a chosen order. Locked posts always come after open ones. Returns `total` so you can page with offset.",
    inputSchema: {
      type: "object",
      properties: {
        status: { type: "array", items: { type: "string", enum: STATUSES }, description: "Only these statuses; leave out for all." },
        tag: { type: "array", items: { type: "string", enum: TAGS }, description: "Only these tags (bug, feature, question); leave out for all." },
        query: { type: "string", description: "Words to find, case-insensitive." },
        sort: { type: "string", enum: Object.keys(SORTS), description: "trending (votes and comments cooled by age, the default), top (votes), discussed (comments) or recent." },
        limit: { type: "integer", minimum: 1, maximum: 500, description: "Default 50." },
        offset: { type: "integer", minimum: 0, description: "Default 0." },
      },
      additionalProperties: false,
    },
    run: (args, b) => {
      const statuses = Array.isArray(args.status) ? args.status.filter(isStatus) : [];
      const tags = Array.isArray(args.tag) ? args.tag.filter(isTag) : [];
      const q = typeof args.query === "string" ? args.query.trim().toLowerCase() : "";
      const sort: Sort = typeof args.sort === "string" && args.sort in SORTS ? (args.sort as Sort) : "trending";
      const limit = Math.min(500, Math.max(1, Number(args.limit) || 50));
      const offset = Math.max(0, Number(args.offset) || 0);
      const found = rank(b.summaries, sort, statuses).filter((p) => (!tags.length || tags.includes(p.tag)) && (!q || b.searchText.get(p.id)!.includes(q)));
      return {
        total: found.length,
        offset,
        posts: found.slice(offset, offset + limit).map((p) => brief(b.full.get(p.id)!)),
      };
    },
  },
  {
    name: "get_post",
    title: "Get a post",
    description: "One post in full: its description, tag, attachments (with URLs), votes, status, the post it duplicates, every comment with its replies, and its history (each change of status, title, description or tag, who made it and when).",
    inputSchema: { type: "object", properties: { id: { type: "integer", description: "The post's number (#12 is 12)." } }, required: ["id"], additionalProperties: false },
    run: (args, b) => {
      const post = b.full.get(Number(args.id));
      if (!post) throw new HttpError(404, `There's no post #${String(args.id)}. Use list_posts to find one.`);
      return post;
    },
  },
  {
    name: "get_roadmap",
    title: "Get the roadmap",
    description: "The roadmap's three columns (Planned, In progress, Completed) in order, each item with its position, description, votes and counts.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: (_, b) => ({ columns: roadmap(b, true) }),
  },
  {
    name: "export_board",
    title: "Export the whole board",
    description: "Everything at once: totals, the status guide, the roadmap, and every post (newest first) with its description, attachments and full discussion. Large; prefer the other tools for a quick look.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: (_, b) => exportBoard(b),
  },
  {
    name: "add_comment",
    title: "Comment as Axiom",
    description: "Posts a comment on a post as Axiom, or a reply to one of its comments (replyTo; a reply to a reply joins that thread). Works on locked posts too. Returns the post with its discussion.",
    inputSchema: {
      type: "object",
      properties: {
        postId: { type: "integer", description: "The post's number." },
        body: { type: "string", description: "The comment in Markdown, up to 3000 characters." },
        replyTo: { type: "integer", description: "A comment's id, to reply to it." },
      },
      required: ["postId", "body"],
      additionalProperties: false,
    },
    act: async (a, env, origin) => {
      const postId = Number(a.postId);
      const commentId = await insertComment(env, { postId, parent: a.replyTo === undefined ? null : Number(a.replyTo) || -1, author: ADMIN, body: a.body });
      return { commentId, post: await postAfter(env, origin, postId) };
    },
  },
  {
    name: "create_post",
    title: "Make a post as Axiom",
    description: "Makes a new post as Axiom, with Axiom's vote on it, at the top of its status's column. Give status planned, started or completed to put it straight on the roadmap. Returns the new post.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "4 to 120 characters." },
        tag: TAG_FIELD,
        body: { type: "string", description: "The description in Markdown, up to 6000 characters." },
        status: { ...STATUS_FIELD, description: `Default open. ${STATUS_FIELD.description}` },
      },
      required: ["title", "tag"],
      additionalProperties: false,
    },
    act: async (a, env, origin) => {
      if (a.status !== undefined && !isStatus(a.status)) throw new HttpError(400, `That isn't a status. ${STATUS_FIELD.description}`);
      const id = await insertPost(env, { title: a.title, body: a.body ?? "", tag: a.tag, author: ADMIN, status: isStatus(a.status) ? a.status : "open" });
      return postAfter(env, origin, id);
    },
  },
  {
    name: "update_post",
    title: "Change a post",
    description: "Changes a post: its title, description, tag, status (which is its roadmap column, and completed, rejected or duplicate lock it), the original it duplicates, and its position in its column. Give only what changes. A change of status, title, description or tag shows in the post's history, signed Axiom. Returns the post as it is now.",
    destructive: true,
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "integer", description: "The post's number." },
        title: { type: "string", description: "A new title, 4 to 120 characters." },
        body: { type: "string", description: "A new description in Markdown, up to 6000 characters (it replaces the whole description)." },
        tag: TAG_FIELD,
        status: STATUS_FIELD,
        duplicateOf: { type: ["integer", "null"], description: "With status duplicate: the original post's number (null clears it)." },
        position: { type: "integer", minimum: 1, description: "Where it goes in its column, 1 being the top. Without it, a status change puts it at the top." },
      },
      required: ["id"],
      additionalProperties: false,
    },
    act: async (a, env, origin) => {
      const id = Number(a.id);
      if ([a.title, a.body, a.tag, a.status, a.duplicateOf, a.position].every((v) => v === undefined)) throw new HttpError(400, "Say what to change: title, body, tag, status, duplicateOf or position.");
      await changePost(env, id, ADMIN, { title: a.title, body: a.body, tag: a.tag, status: a.status, dupOf: a.duplicateOf, position: a.position });
      return postAfter(env, origin, id);
    },
  },
  {
    name: "delete_post",
    title: "Delete a post",
    description: "Deletes a post for good, with its comments, votes, history and attachments. It can't be undone, and its number is never reused. Only do this when you're asked to.",
    destructive: true,
    inputSchema: { type: "object", properties: { id: { type: "integer", description: "The post's number." } }, required: ["id"], additionalProperties: false },
    act: async (a, env) => {
      const id = Number(a.id);
      await removePost(env, id, ADMIN);
      return { deleted: id };
    },
  },
];

const runTool = async (tool: Tool, args: Args, env: Env, origin: string) => (tool.act ? tool.act(args, env, origin) : tool.run!(args, await loadBoard(env, origin)));

/** The JSON doors onto the same tools: method and path, and how they become a tool's arguments. */
const REST: [string, RegExp, string, (m: RegExpExecArray, body: Args) => Args][] = [
  ["GET", /^\/api\/agent\/board$/, "export_board", () => ({})],
  ["GET", /^\/api\/agent\/roadmap$/, "get_roadmap", () => ({})],
  ["GET", /^\/api\/agent\/posts\/(\d+)$/, "get_post", (m) => ({ id: Number(m[1]) })],
  ["POST", /^\/api\/agent\/posts$/, "create_post", (_, b) => b],
  ["PATCH", /^\/api\/agent\/posts\/(\d+)$/, "update_post", (m, b) => ({ ...b, id: Number(m[1]) })],
  ["POST", /^\/api\/agent\/posts\/(\d+)\/comments$/, "add_comment", (m, b) => ({ ...b, postId: Number(m[1]) })],
  ["DELETE", /^\/api\/agent\/posts\/(\d+)$/, "delete_post", (m) => ({ id: Number(m[1]) })],
];

const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const rpc = (id: unknown, result: unknown) => json({ jsonrpc: "2.0", id, result });
const rpcError = (id: unknown, code: number, message: string, status = 200) => json({ jsonrpc: "2.0", id, error: { code, message } }, status);

/** One JSON-RPC message from an MCP client. Notifications (no id) are acknowledged and need nothing back. */
async function mcp(req: Request, env: Env, origin: string): Promise<Response> {
  if (req.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const msg = (await req.json().catch(() => undefined)) as { id?: unknown; method?: unknown; params?: Record<string, unknown> } | undefined;
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return rpcError(null, -32700, "Send one JSON-RPC message as JSON.", 400);
  const { id, method, params = {} } = msg;
  if (id === undefined || id === null) return new Response(null, { status: 202 });
  switch (method) {
    case "initialize": {
      const asked = params.protocolVersion;
      return rpc(id, {
        protocolVersion: typeof asked === "string" && PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "axiom-feedback", title: "Axiom Feedback", version: "1.0.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return rpc(id, {});
    case "tools/list":
      return rpc(id, {
        tools: TOOLS.map(({ run, act: _, destructive, ...t }) => ({ ...t, annotations: { readOnlyHint: !!run, destructiveHint: !!destructive, openWorldHint: false } })),
      });
    case "tools/call": {
      const tool = TOOLS.find((t) => t.name === params.name);
      if (!tool) return rpcError(id, -32602, `There's no tool named ${String(params.name)}. Call tools/list.`);
      try {
        const out = await runTool(tool, (params.arguments ?? {}) as Args, env, origin);
        return rpc(id, { content: [{ type: "text", text: JSON.stringify(out, null, 2) }] });
      } catch (e) {
        if (!(e instanceof HttpError)) throw e;
        return rpc(id, { content: [{ type: "text", text: e.message }], isError: true });
      }
    }
    default:
      return rpcError(id, -32601, `This server doesn't handle ${String(method)}.`);
  }
}

/** /mcp and /api/agent/*, after the token check. A wrong token counts against the sign-in limit. */
export async function handleAgent(req: Request, env: Env, path: string): Promise<Response> {
  const token = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") ?? "")?.[1];
  if (!env.AGENT_TOKEN || !token || !(await passwordMatches(token, env.AGENT_TOKEN))) {
    const ip = req.headers.get("CF-Connecting-IP") ?? "local";
    if (env.LOGINS && !(await env.LOGINS.limit({ key: ip })).success) throw new HttpError(429, "Too many wrong tokens. Wait a minute.");
    return json({ error: "Send the agent token as Authorization: Bearer <token>." }, 401, { "WWW-Authenticate": 'Bearer realm="axiom-feedback"' });
  }
  const origin = new URL(req.url).origin;
  if (path === "/mcp") return mcp(req, env, origin);
  for (const [method, re, name, toArgs] of REST) {
    const m = re.exec(path);
    if (!m || req.method !== method) continue;
    const body = method === "GET" || method === "DELETE" ? {} : ((await req.json().catch(() => null)) as Args | null);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "Send the fields as a JSON object.");
    const tool = TOOLS.find((t) => t.name === name)!;
    return json(await runTool(tool, toArgs(m, body), env, origin), method === "POST" ? 201 : 200);
  }
  throw new HttpError(404, "The agent API has GET /api/agent/board, /roadmap and /posts/:id, POST /posts and /posts/:id/comments, PATCH and DELETE /posts/:id, and /mcp.");
}
