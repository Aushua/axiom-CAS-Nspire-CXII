// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The page's side of the API (worker/index.ts), and who this browser is: a
 * random id kept in localStorage, sent with every request. The Worker turns
 * it into the person's two-word name; the page works out the same name to
 * show it before they post. Clearing the browser's data starts a new name.
 */
import { hashId, nameOf } from "../shared/names";
import type { PostPage, PostSummary, Status, Tag } from "../shared/types";

const KEY = "axiom-feedback-id";

function browserId(): string {
  let id = localStorage.getItem(KEY);
  if (!id) localStorage.setItem(KEY, (id = crypto.randomUUID()));
  return id;
}

const ID = browserId();

/** The name this browser posts under. */
export const myName: Promise<string> = hashId(ID).then(nameOf);

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("X-Feedback-Id", ID);
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { ...init, headers });
  } catch {
    throw new Error("Couldn't reach the feedback board. Check your connection and try again.");
  }
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `Something went wrong (${res.status}). Try again.`);
  return body;
}

const send = (method: string, body: unknown): RequestInit => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  /** Whether this browser is signed in as Axiom, and Turnstile's site key (null until it's set up). */
  me: () => call<{ admin: boolean; turnstile: string | null }>("/me"),
  posts: () => call<{ posts: PostSummary[] }>("/posts").then((r) => r.posts),
  post: (id: number) => call<PostPage>(`/posts/${id}`),
  /** title, body, tag, files (and status, for Axiom). */
  create: (form: FormData) => call<{ id: number }>("/posts", { method: "POST", body: form }),
  vote: (id: number) => call<{ votes: number; voted: boolean }>(`/posts/${id}/vote`, { method: "POST" }),
  /** body, files, parent. */
  comment: (id: number, form: FormData) => call<{ id: number }>(`/posts/${id}/comments`, { method: "POST", body: form }),
  /** Its author edits title, body and tag; Axiom also sets status, dupOf and pos. */
  update: (id: number, change: { title?: string; body?: string; tag?: Tag; status?: Status; dupOf?: number | null; pos?: number }) => call(`/posts/${id}`, send("PATCH", change)),
  remove: (id: number) => call(`/posts/${id}`, { method: "DELETE" }),
  removeComment: (id: number) => call(`/comments/${id}`, { method: "DELETE" }),
  login: (password: string) => call<{ admin: boolean }>("/admin/login", send("POST", { password })),
  logout: () => call<{ admin: boolean }>("/admin/logout", { method: "POST" }),
};

export const fileUrl = (key: string) => `/api/files/${key}`;
