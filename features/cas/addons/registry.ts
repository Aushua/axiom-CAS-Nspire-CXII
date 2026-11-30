// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Every add-on Axiom offers, in one place: what the store (addons-panel.tsx)
 * shows (name, author, category, words, icon, screenshots), what each may
 * do, and which ones this browser has installed. An add-on's code is a chunk
 * of its own, loaded by `load` only once it's installed; the service worker
 * keeps it for offline use alongside the core (scripts/precache.mjs splits
 * the build by the `features/cas/<id>/addon.tsx` entries, so `id` must name
 * that folder). Screenshots are `features/cas/<id>/screenshots/1.png`, 2.png …,
 * shown in that order.
 */
import {
  Accessibility,
  Bot,
  GraduationCap,
  PanelsLeftBottom,
  Presentation,
  Quote,
  Share2,
  Sparkles,
  Target,
  Undo2,
  Usb,
  type LucideIcon,
} from "lucide-react";
import { cacheAddons } from "@/src/offline";
import { pref, setPref } from "../state/persist";
import type { PressToTest } from "../state/ptt";
import type { AddonModule, Permission } from "./api";

/** The store's shelves. One with no add-ons isn't shown. */
export const CATEGORIES = {
  ai: { name: "AI", icon: Sparkles, blurb: "Help from a model you choose, with your own key." },
  study: { name: "Study", icon: GraduationCap, blurb: "Practice, revision and reference beside the calculator." },
  teaching: { name: "Teaching", icon: Presentation, blurb: "Make, show and mark work with a class." },
  access: { name: "Accessibility", icon: Accessibility, blurb: "Other ways to read and enter maths." },
  share: { name: "Export & share", icon: Share2, blurb: "Your documents in other forms and places." },
  hardware: { name: "Hardware", icon: Usb, blurb: "Working with real calculators and devices." },
} as const satisfies Record<string, { name: string; icon: LucideIcon; blurb: string }>;

export type Category = keyof typeof CATEGORIES;

/** A block under Features on an add-on's page. */
export type Feature = { icon: LucideIcon; title: string; body: string };

export type AddonEntry = {
  id: string;
  name: string;
  /** Shown as "by …". */
  author: string;
  category: Category;
  /** One line, under its name in lists. */
  tagline: string;
  /** A short overview for its page: paragraphs split by a blank line, with **bold**, *italic* and `code`. */
  about: string;
  /** What it does, a block each, under Features. */
  features: Feature[];
  icon: LucideIcon;
  /** The icon tile's colours: Tailwind gradient stops, written out so Tailwind finds them. */
  tint: string;
  /** In the store's Featured banner. */
  featured?: boolean;
  /**
   * Counts shown in the store, only when present. Nothing in Axiom counts
   * installs or likes (no server: AGENTS.md), so these stay empty until a
   * source for them exists; a student's own like is kept in this browser.
   */
  stats?: { installs?: number; likes?: number };
  /** A button of its own in the header (the Add-ons menu opens every installed one). */
  button?: string;
  /** What it may do, each with the reason shown in the store. */
  permissions: { p: Permission; why: string }[];
  /** Who "network" lets it talk to, in words for the student. */
  hosts?: string[];
  /**
   * Everything it keeps in the browser, deleted if the student asks when
   * removing it. what: those things in words ("its chats …"), for that box.
   */
  data: { what?: string; prefs?: string[]; local?: string[]; idb?: string[] };
  /** A link this add-on opens (its #fragment prefix): a student without it is told to install it. */
  link?: string;
  /** Switched off by this Press-to-Test. */
  blocked?: (ptt: PressToTest) => boolean;
  load: () => Promise<AddonModule>;
};

export const ADDONS: AddonEntry[] = [
  {
    id: "ai",
    name: "Assistant",
    author: "Axiom",
    category: "ai",
    tagline: "An AI tutor that works the calculator with you",
    about:
      "Ask about your maths and get an answer **beside the calculator**, worked on the calculator itself so you can see how.\n\nIt uses *your own key* from Anthropic, OpenAI, Google or any OpenAI-compatible service. Messages go straight from this browser to that provider, and nowhere else.",
    features: [
      { icon: Bot, title: "Works the calculator", body: "Reads the screen and your document, then presses the keys and menus it explains, so you can follow along." },
      { icon: Target, title: "Four modes", body: "**Solve** works it out, **Guide** hints a step at a time, **Check** marks your working and **Exam** answers as an exam expects." },
      { icon: Quote, title: "Cites its sources", body: "Each result points at the entry or cell it came from; a click rings it on your page." },
      { icon: Undo2, title: "Undo any reply", body: "Take back everything a reply changed in your document with one click." },
      { icon: PanelsLeftBottom, title: "AI mode", body: "The chat takes the whole page, with the live calculator inside the conversation." },
    ],
    icon: Sparkles,
    tint: "from-sky-400 via-indigo-500 to-violet-600",
    featured: true,
    button: "Assistant",
    permissions: [
      { p: "calculator", why: "Reads the screen and your document, and presses keys and runs commands to show you how." },
      { p: "documents", why: "Opens and saves the documents a chat works on, and can undo what a reply changed." },
      { p: "panel", why: "A chat panel beside the calculator." },
      { p: "page", why: "AI mode: the chat takes the page, with the calculator inside it." },
      { p: "webmcp", why: "Can offer the same tools to AI agents built into your browser (you can turn this off in its settings)." },
      { p: "network", why: "Sends your messages, and what's on the calculator, to the AI provider you choose." },
    ],
    hosts: ["The AI provider you choose in its settings, with your own key"],
    data: { what: "its chats and saved settings (including your API key)", prefs: ["ai"], local: ["axiom.chat.active"], idb: ["axiom-chats"] },
    blocked: (p) => p.noAssistant,
    load: () => import("../ai/addon"),
  },
];

/** How an add-on opens: its side panel, or its full page when it has no panel. */
export const opensAs = (a: AddonEntry): "panel" | "page" | null =>
  a.permissions.some((x) => x.p === "panel") ? "panel" : a.permissions.some((x) => x.p === "page") ? "page" : null;

/** Whether this Press-to-Test switches it off whatever its settings (a test with nothing else switched off). */
export const offInTests = (a: AddonEntry) =>
  Boolean(a.blocked?.({ since: 0, angle: "rad", noIsPrime: false, noVectors: false, no3d: false, noPython: false, noAssistant: false }));

const SHOTS = import.meta.glob<string>("../*/screenshots/*.png", { eager: true, query: "?url", import: "default" });

/** An add-on's screenshots, 1.png first. */
export const screenshotsOf = (id: string): string[] =>
  Object.entries(SHOTS)
    .map(([path, url]) => ({ n: Number(new RegExp(`^\\.\\./${id}/screenshots/(\\d+)\\.png$`).exec(path)?.[1]), url }))
    .filter((s) => Number.isFinite(s.n))
    .sort((a, b) => a.n - b.n)
    .map((s) => s.url);

const BANNERS = import.meta.glob<string>("../*/banner.png", { eager: true, query: "?url", import: "default" });

/** An add-on's store banner (`features/cas/<id>/banner.png`), which takes the whole Featured slide when it has one. */
export const bannerOf = (id: string): string | undefined => BANNERS[`../${id}/banner.png`];

/** The add-ons this student liked, kept in this browser only. */
export const likedAddons = (): string[] => pref<string[]>("addonLikes", []);
export const setLiked = (id: string, on: boolean): string[] => {
  const ids = likedAddons().filter((x) => x !== id).concat(on ? [id] : []);
  setPref("addonLikes", ids);
  return ids;
};

export const addonById = (id: string) => ADDONS.find((a) => a.id === id);

/**
 * The installed ids. Before Add-ons existed the assistant came with every
 * copy, so a student who had already set it up (an `ai` pref) keeps it.
 */
export const installedFrom = (addons: string[] | null, aiPref: unknown): string[] =>
  (addons ?? (aiPref != null ? ["ai"] : [])).filter((id) => addonById(id));

export const installed = (): string[] => installedFrom(pref<string[] | null>("addons", null), pref<unknown>("ai", null));

/** The installed add-ons this session may run: Press-to-Test can switch some off. */
export const activeAddons = (ids: string[], ptt: PressToTest | null): AddonEntry[] =>
  ADDONS.filter((a) => ids.includes(a.id) && !(ptt && a.blocked?.(ptt)));

/**
 * Downloads the add-on and keeps it for offline use; rejects if the download
 * fails (it stays uninstalled). progress: 0 to 1, as its code and then its
 * offline copy arrive.
 */
export async function install(id: string, progress?: (part: number) => void): Promise<string[]> {
  const entry = addonById(id);
  if (!entry) throw new Error(`No add-on called ${id}`);
  progress?.(0.05);
  await entry.load();
  progress?.(0.3);
  const ids = [...new Set([...installed(), id])];
  setPref("addons", ids);
  await cacheAddons(ids, id, (p) => progress?.(0.3 + 0.7 * p)).catch((err) => console.warn("Add-on not kept for offline use:", err));
  progress?.(1);
  return ids;
}

/** Removes the add-on's files from the offline cache; forget: its data (chats, settings, key) too. */
export async function uninstall(id: string, forget: boolean): Promise<string[]> {
  const ids = installed().filter((x) => x !== id);
  setPref("addons", ids);
  const data = addonById(id)?.data;
  if (forget && data) {
    try {
      for (const k of data.prefs ?? []) window.localStorage.removeItem(`axiom.${k}`);
      for (const k of data.local ?? []) window.localStorage.removeItem(k);
    } catch {
      // Storage unavailable: nothing was kept.
    }
    // The add-on's code may hold a database open until the page reloads; the browser deletes it then.
    for (const db of data.idb ?? []) indexedDB.deleteDatabase(db);
  }
  await cacheAddons(ids, id).catch((err) => console.warn("Add-on files not removed from the offline cache:", err));
  return ids;
}
