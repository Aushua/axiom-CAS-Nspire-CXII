// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The board's four addresses: / (requests), /roadmap, /posts/:id and /admin.
 * Workers' assets send every path to index.html, and the page reads the path.
 */
import { useSyncExternalStore, type MouseEvent } from "react";

export type Route = { page: "board" } | { page: "roadmap" } | { page: "post"; id: number } | { page: "admin" };

export function parse(path: string): Route {
  const post = /^\/posts\/(\d+)/.exec(path);
  if (post) return { page: "post", id: Number(post[1]) };
  if (/^\/roadmap\/?$/.test(path)) return { page: "roadmap" };
  if (/^\/admin\/?$/.test(path)) return { page: "admin" };
  return { page: "board" };
}

const listen = (f: () => void) => (addEventListener("popstate", f), () => removeEventListener("popstate", f));

export const useRoute = (): Route => parse(useSyncExternalStore(listen, () => location.pathname));

export function go(to: string) {
  if (to === location.pathname) return;
  history.pushState(null, "", to);
  dispatchEvent(new PopStateEvent("popstate"));
  scrollTo({ top: 0 });
}

/** An <a>'s onClick that stays in the page, unless the click asks for a new tab. */
export const navigate = (to: string) => (e: MouseEvent) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  go(to);
};
