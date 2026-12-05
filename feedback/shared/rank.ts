// SPDX-License-Identifier: GPL-3.0-or-later
/** The board's sort orders and status filter, worked out in the page from the whole list (pure, tested). */
import { isLocked, type PostSummary, type Status } from "./types";

export const SORTS = { trending: "Trending", top: "Most wanted", discussed: "Most discussed", recent: "Recent" } as const;
export type Sort = keyof typeof SORTS;

const HOUR = 3_600_000;

/** Votes and replies, cooled by age, so a fresh idea with a few votes can sit above an old one with many. */
const heat = (p: PostSummary, now: number) => (p.votes + p.comments / 2 + 1) / Math.pow((now - p.created) / HOUR + 2, 1.3);

const KEY: Record<Sort, (p: PostSummary, now: number) => number> = {
  trending: heat,
  top: (p) => p.votes,
  discussed: (p) => p.comments,
  recent: (p) => p.created,
};

/**
 * The posts to list: those whose status is ticked (none ticked: all), that match the search, in the
 * chosen order. Locked posts (completed, rejected, duplicate) always come after the open ones.
 */
export function rank(posts: PostSummary[], sort: Sort, statuses: Status[] = [], query = "", now = Date.now()): PostSummary[] {
  const q = query.trim().toLowerCase();
  const key = KEY[sort];
  return posts
    .filter((p) => statuses.length === 0 || statuses.includes(p.status))
    .filter((p) => !q || p.title.toLowerCase().includes(q) || p.excerpt.toLowerCase().includes(q))
    .map((p) => ({ p, locked: isLocked(p.status), k: key(p, now) }))
    .sort((a, b) => Number(a.locked) - Number(b.locked) || b.k - a.k || b.p.created - a.p.created)
    .map((x) => x.p);
}

/** How many posts have each status, among those matching the search, for the filter's counts. */
export function countByStatus(posts: PostSummary[], query = ""): Partial<Record<Status, number>> {
  const counts: Partial<Record<Status, number>> = {};
  for (const p of rank(posts, "recent", [], query)) counts[p.status] = (counts[p.status] ?? 0) + 1;
  return counts;
}

/** A roadmap column's cards, in their dragged order. */
export const column = (posts: PostSummary[], status: Status) => posts.filter((p) => p.status === status).sort((a, b) => a.pos - b.pos || b.created - a.created);

/** Where a card dropped between two others goes: halfway, or one past the end it joins. */
export function posBetween(before: number | undefined, after: number | undefined): number {
  if (before === undefined && after === undefined) return 0;
  if (before === undefined) return after! - 1;
  if (after === undefined) return before + 1;
  return (before + after) / 2;
}

const words = (s: string) => new Set(s.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []);

/** Open requests whose titles share words with one being typed, so an idea already asked for gets a vote instead. */
export function similar(posts: PostSummary[], title: string, max = 3): PostSummary[] {
  const mine = words(title);
  if (mine.size === 0) return [];
  return posts
    .filter((p) => !isLocked(p.status))
    .map((p) => ({ p, n: [...words(p.title)].filter((w) => mine.has(w)).length }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || b.p.votes - a.p.votes)
    .slice(0, max)
    .map((x) => x.p);
}

/** Markdown as plain words, for a list's excerpt: no syntax, code blocks gone, links and pictures by their text. */
export const plain = (md: string) =>
  md
    .replace(/```[\s\S]*?(```|$)/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/\*\*|__|~~|[*`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
