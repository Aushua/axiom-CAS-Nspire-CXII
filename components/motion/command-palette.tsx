"use client";
// beui.dev/components/blocks/command-palette

import { observeElementRect, useVirtualizer } from "@tanstack/react-virtual";
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Search, type LucideIcon } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { EASE_OUT } from "@/lib/ease";
import { useFocusTrap } from "@/lib/hooks/use-focus-trap";
import { useOnOpen } from "@/lib/hooks/use-on-open";
import { useRowCursor } from "@/lib/hooks/use-row-cursor";
import { useMessages } from "@/lib/i18n";
import { useTouchCapable } from "@/lib/hooks/use-touch-capable";
import { PresenceGate } from "@/lib/presence-gate";
import { useScrollLock } from "@/lib/scroll-lock";
import { cn } from "@/lib/utils";
import { searchCommands } from "@/lib/command-search";
import { comboOf } from "@/features/cas/extend";

export type CommandItem = {
  /** Unique key for the command, also stored in the recent list. */
  id: string;
  /** Name shown in the row and matched by search. */
  label: string;
  /** Axiom: a second, smaller line under the label (a command's menu path). */
  description?: ReactNode;
  /** Heading the command is listed under; also searched. Default: "Results" */
  group?: string;
  /** Extra search terms, such as aliases, that match this command. */
  keywords?: string[];
  /** Lucide icon shown before the label. */
  icon?: LucideIcon;
  /** Content shown after the label, such as a status tag. */
  badge?: ReactNode;
  /** Axiom: the word this command answers to besides its label, drawn beside it. */
  alias?: string;
  /** Axiom: the keys recorded to run this command, drawn as its key. */
  hotkey?: string;
  /** Axiom: left out of the list until Manage shows it. */
  hidden?: boolean;
  /**
   * Axiom: whether the palette's own actions (alias, shortcut, hide) apply.
   * Document-derived entries (which page to go to) aren't managed. Default true.
   */
  actions?: boolean;
  /** Called when the command is chosen, before the palette closes. */
  onSelect: () => void;
};

/** English defaults. Override per instance with `labels`, or app-wide with `LocaleProvider`. */
export const commandPaletteMessages = {
  placeholder: "Type a command or search…",
  empty: "No results found.",
  close: "Close command palette",
  dialog: "Command palette",
  list: "Commands",
  results: "Results",
  navigate: "Navigate",
  select: "Select",
  dismiss: "Close",
  recent: "Recent",
  clearRecent: "Clear recent",
};

export type CommandPaletteMessages = typeof commandPaletteMessages;

export interface CommandPaletteProps {
  /** Commands to search, each with a label, optional group and an `onSelect` action. */
  items: CommandItem[];
  /** Opens with Cmd/Ctrl + this key; Axiom: "shift+k" for Cmd/Ctrl+Shift+K. Default: "k" */
  shortcut?: string;
  /** Hint text in the search field. Default: "Type a command or search…" */
  placeholder?: string;
  /** Text shown when no command matches. Default: "No results found." */
  emptyMessage?: string;
  /** Whether the palette is open, for controlled use. */
  open?: boolean;
  /** Called with the new open state when the palette opens or closes. */
  onOpenChange?: (open: boolean) => void;
  /** Override any built-in string. `results` names items without a `group`. */
  labels?: Partial<CommandPaletteMessages>;
  /**
   * Remember the commands people pick and list them first, under "Recent",
   * while the search is empty. Saved in localStorage; pass a string to choose
   * the storage key. Default: off
   */
  recent?: boolean | string;
  /** Axiom: the palette's own actions on a row: a word to find it by, keys to run it, or no longer listing it. */
  onAlias?: (id: string, alias: string | null) => void;
  onHotkey?: (id: string, combo: string | null) => void;
  onHide?: (id: string, hidden: boolean) => void;
  /** Axiom: why a combination can't be recorded (taken, or it isn't one), or null. */
  checkHotkey?: (combo: string, id: string) => string | null;
  /** How many recent commands to keep. Default: 5 */
  recentLimit?: number;
  /**
   * Axiom: the settings list — every command, hidden ones included — shown by
   * Manage. It isn't run from there: a row opens its alias, shortcut and hiding.
   */
  settingsItems?: CommandItem[];
  /** Classes for the dialog panel. */
  className?: string;
}

const RECENT_KEY = "beui-command-palette-recent";

/** Axiom: what the palette shows. Each keeps the keyboard's arrows and Enter working. */
type Mode = "browse" | "manage" | "actions" | "alias" | "hotkey";

type ActionRow = { id: string; label: string; run: () => void };

/** Axiom: the way to the settings from anywhere, even with every command hidden. */
const MANAGE_ID = "palette:manage";
const MANAGE_ITEM: CommandItem = {
  id: MANAGE_ID,
  label: "Manage commands…",
  group: "Palette",
  description: "Aliases, shortcuts, and what the palette shows",
  keywords: ["palette", "alias", "shortcut", "hotkey", "hide", "hidden", "settings"],
  actions: false,
  onSelect: () => {},
};

/** Recent command ids, newest first. Storage can be blocked or hold junk. */
function readRecent(key: string): string[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

function writeRecent(key: string, ids: string[]) {
  try {
    if (ids.length) localStorage.setItem(key, JSON.stringify(ids));
    else localStorage.removeItem(key);
  } catch {
    // Storage blocked (private mode, quota): recents just don't persist.
  }
}

// Opened by a shortcut many times a day, so it must read as instant: a short
// fade and drop, no scale, and an exit that mirrors it a little faster.
const PANEL_IN = { duration: 0.18, ease: EASE_OUT } as const;
const PANEL_OUT = { duration: 0.14, ease: EASE_OUT } as const;
const DROP_PX = 8;
// The active row's tint follows arrow keys; a short tween keeps it on the row
// without lag or overshoot.
const HIGHLIGHT = { duration: 0.15, ease: EASE_OUT } as const;

// Fixed sizes the list height is computed from; keep in step with the
// classes below (p-2, label pt-1.5 pb-1 with a 16px line, mb-2, h-9 rows).
const LIST_PAD = 16;
const GROUP_LABEL = 26;
const GROUP_GAP = 8;
const ROW = 36;
// Axiom: a row with a description line under its label.
const ROW_TALL = 52;
const rowSize = (it: CommandItem) => (it.description ? ROW_TALL : ROW);
// Room for the empty state when nothing matches a short list.
const LIST_MIN = 160;
// The list's tallest size (22rem); it may be shorter on short screens.
const LIST_MAX = 352;

type Entry =
  | { kind: "label"; key: string; group: string; size: number }
  | { kind: "row"; key: string; item: CommandItem; index: number; size: number };

const KEY =
  "inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-border px-1 font-sans text-[12px] text-muted-foreground";

export function CommandPalette({
  items,
  shortcut = "k",
  placeholder: placeholderProp,
  emptyMessage: emptyMessageProp,
  open: controlledOpen,
  onOpenChange,
  labels,
  recent = false,
  onAlias,
  onHotkey,
  onHide,
  checkHotkey,
  recentLimit = 5,
  settingsItems,
  className,
}: CommandPaletteProps) {
  const t = useMessages("commandPalette", commandPaletteMessages, labels);
  const placeholder = placeholderProp ?? t("placeholder");
  const emptyMessage = emptyMessageProp ?? t("empty");
  const [internalOpen, setInternalOpen] = useState(false);
  const controlled = controlledOpen !== undefined;
  const open = controlled ? controlledOpen : internalOpen;
  const setOpen = useCallback(
    (v: boolean) => {
      if (!controlled) setInternalOpen(v);
      onOpenChange?.(v);
    },
    [controlled, onOpenChange],
  );

  const [query, setQuery] = useState("");
  // Axiom: the palette's own settings are worked from inside it, with the
  // keyboard: "manage" lists every command (hidden ones too), and "actions" is
  // the row's own menu (alias, shortcut, hide) without a pointer.
  const [mode, setMode] = useState<Mode>("browse");
  const [targetId, setTargetId] = useState<string | null>(null);
  const [actionIndex, setActionIndex] = useState(0);
  const [actionsFrom, setActionsFrom] = useState<"browse" | "manage">("browse");
  const [draft, setDraft] = useState("");
  const [captured, setCaptured] = useState<string | null>(null);
  const [captureError, setCaptureError] = useState<string | null>(null);
  // Portal target only exists client-side; render nothing during SSR/hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const uid = useId();
  const reduce = useReducedMotion();
  const canTouch = useTouchCapable();
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  // The actions mode's buttons, so the arrow keys can move focus to one.
  const actionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Axiom: mid-action (a row's menu, an alias, a shortcut being recorded),
      // the palette's own shortcut doesn't close it under the keys being pressed.
      if (mode !== "browse" && mode !== "manage") return;
      // Axiom: a "shift+" shortcut needs Shift, and a plain one needs it up.
      const shift = shortcut.toLowerCase().startsWith("shift+");
      if (
        (e.metaKey || e.ctrlKey) &&
        e.shiftKey === shift &&
        e.key.toLowerCase() === shortcut.toLowerCase().replace(/^shift\+/, "")
      ) {
        e.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, shortcut, setOpen, mode]);

  // A modal dialog: Tab stays inside, Escape closes, and focus goes back to
  // whatever opened it.
  const close = useCallback(() => setOpen(false), [setOpen]);
  useFocusTrap(open && mounted, panelRef, { onEscape: close });
  useScrollLock(open);

  /** The row the actions, alias and shortcut modes work on. */
  const target = useMemo(
    () => items.find((it) => it.id === targetId) ?? settingsItems?.find((it) => it.id === targetId) ?? null,
    [items, settingsItems, targetId],
  );
  const settings = settingsItems ?? items;
  // Browse leaves hidden commands out; Manage lists every command (its own
  // settings list, which doesn't depend on the page or document), and the way
  // in stays at the end so hiding the last shown command can't lock anyone out.
  const pool = useMemo(
    () => (mode === "manage" ? settings : [...items.filter((it) => !it.hidden), MANAGE_ITEM]),
    [mode, items, settings],
  );
  const filtered = useMemo(() => searchCommands(pool, query), [pool, query]);

  /** The row's menu, if the command has one. */
  const openActions = (it: CommandItem) => {
    if (it.actions === false) return;
    setTargetId(it.id);
    setActionIndex(0);
    setActionsFrom(mode === "manage" ? "manage" : "browse");
    setMode("actions");
  };

  const recentKey = recent ? (typeof recent === "string" ? recent : RECENT_KEY) : null;
  // A palette rendered already open has no opening render for `useOnOpen` to
  // catch, so the first state reads storage too. On the server the read finds
  // no storage and returns nothing; the palette renders nothing there anyway.
  const [recentIds, setRecentIds] = useState<string[]>(() =>
    open && recentKey ? readRecent(recentKey) : [],
  );
  // Recent ids that still name an item, newest first. Ids of commands that
  // have since gone (or are hidden) are dropped rather than shown as blanks.
  const recentItems = useMemo(
    () =>
      recentIds
        .map((id) => pool.find((it) => it.id === id))
        .filter((it): it is CommandItem => Boolean(it))
        .slice(0, recentLimit),
    [recentIds, pool, recentLimit],
  );
  // Recents show only while the search is empty; typing searches everything.
  const showRecent = mode === "browse" && recentItems.length > 0 && query.trim() === "";

  // Reserve the icon column only when at least one item brings an icon, so
  // icon-less lists don't render a dead gap before every label.
  const hasIcons = useMemo(() => pool.some((it) => it.icon), [pool]);

  // The list is as tall as the unfiltered items need (rows and group labels
  // have fixed heights), capped, and keeps that height while results filter,
  // so the panel never jumps as you type and a short list leaves no void.
  // Recents move rows into their own group, so they add one label.
  const listHeight = useMemo(() => {
    const groups = new Set(pool.map((it) => it.group ?? "")).size + (showRecent ? 1 : 0);
    return LIST_PAD + groups * GROUP_LABEL + Math.max(0, groups - 1) * GROUP_GAP + pool.reduce((sum, it) => sum + rowSize(it), 0);
  }, [pool, showRecent]);

  const fallbackGroup = t("results");
  const recentLabel = t("recent");
  const grouped = useMemo(() => {
    const map = new Map<string, CommandItem[]>();
    // A recent command is listed once, at the top, not again in its group.
    const listed = new Set(showRecent ? recentItems : []);
    filtered.forEach((it) => {
      if (listed.has(it)) return;
      const g = it.group ?? fallbackGroup;
      const groupItems = map.get(g) ?? [];
      groupItems.push(it);
      map.set(g, groupItems);
    });
    const groups = Array.from(map.entries());
    return showRecent ? [[recentLabel, recentItems] as [string, CommandItem[]], ...groups] : groups;
  }, [filtered, fallbackGroup, showRecent, recentItems, recentLabel]);

  // Grouping reorders the list, so the rendered order is not the filtered
  // order whenever two groups interleave. Everything that has to agree on
  // "which row" - the highlight, the ids, Enter, the scroll - reads this one
  // array, so they cannot drift apart.
  const rows = useMemo(() => grouped.flatMap(([, list]) => list), [grouped]);

  const { activeIndex: active, moveTo, moveActive } = useRowCursor(rows, `${mode}\u0000${query}`);

  /** Back to the list the row's menu came from, with that command highlighted. */
  const backToList = (id: string) => {
    setMode(actionsFrom);
    setTargetId(null);
    moveTo(id);
  };

  // The row's own menu. It changes with the command's state: a shortcut can be
  // removed once it exists, and a hidden command can be shown again. Every choice
  // goes back to the list, except the ones that open the alias field or recorder.
  const actions: ActionRow[] = target
    ? [
        {
          id: "alias",
          label: target.alias ? "Change alias…" : "Add alias…",
          run: () => {
            setDraft(target.alias ?? "");
            setMode("alias");
          },
        },
        ...(target.alias
          ? [
              {
                id: "unalias",
                label: "Remove alias",
                run: () => {
                  onAlias?.(target.id, null);
                  backToList(target.id);
                },
              },
            ]
          : []),
        {
          id: "hotkey",
          label: target.hotkey ? "Change shortcut…" : "Record shortcut…",
          run: () => {
            setCaptured(null);
            setCaptureError(null);
            setMode("hotkey");
          },
        },
        ...(target.hotkey
          ? [
              {
                id: "unhotkey",
                label: "Remove shortcut",
                run: () => {
                  onHotkey?.(target.id, null);
                  backToList(target.id);
                },
              },
            ]
          : []),
        {
          id: "hide",
          label: target.hidden ? "Show in the palette" : "Hide from the palette",
          run: () => {
            onHide?.(target.id, !target.hidden);
            backToList(target.id);
          },
        },
        { id: "back", label: "Back", run: () => backToList(target.id) },
      ]
    : [];

  // The list is virtualized: group labels and rows become one flat list of
  // fixed heights, and only the slice in view (plus a little overscan) is
  // drawn. Opening or typing over hundreds of commands then renders a dozen
  // rows, not all of them. `rows` stays whole, so the cursor, Enter and the
  // ids still see every result.
  const entries = useMemo(() => {
    const out: Entry[] = [];
    let index = 0;
    grouped.forEach(([group, list], groupIndex) => {
      out.push({
        kind: "label",
        key: `group:${group}`,
        group,
        size: GROUP_LABEL + (groupIndex > 0 ? GROUP_GAP : 0),
      });
      for (const item of list) out.push({ kind: "row", key: item.id, item, index: index++, size: rowSize(item) });
    });
    return out;
  }, [grouped]);
  // Entry index of each row, so the cursor can scroll its row into view.
  const rowEntry = useMemo(
    () => entries.flatMap((entry, i) => (entry.kind === "row" ? [i] : [])),
    [entries],
  );

  const visibleHeight = Math.min(Math.max(listHeight, LIST_MIN), LIST_MAX);
  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => listRef.current,
    estimateSize: (i) => entries[i]?.size ?? ROW,
    getItemKey: (i) => entries[i]?.key ?? i,
    paddingStart: LIST_PAD / 2,
    paddingEnd: LIST_PAD / 2,
    overscan: 6,
    // The list's size before it is measured, so the opening render already
    // holds the rows in view instead of an empty frame.
    initialRect: { width: 0, height: visibleHeight },
    // A list that measures 0 tall (no layout yet, or a test DOM) keeps its
    // known height, so its rows still render and the active row exists.
    observeElementRect: (instance, cb) =>
      observeElementRect(instance, (rect) =>
        cb(rect.height > 0 ? rect : { width: rect.width, height: visibleHeight }),
      ),
    enabled: open,
  });
  // Rows drawn right now. The field names the active row only when it is
  // one of them, so the reference never points at a missing element.
  const drawnRows = new Set(
    virtualizer.getVirtualItems().flatMap((virtual) => {
      const entry = entries[virtual.index];
      return entry?.kind === "row" ? [entry.index] : [];
    }),
  );

  // Clearing the query would drop the cursor on its own, but only if it had
  // changed; `moveTo(null)` covers reopening on an already-empty query.
  useOnOpen(open, () => {
    setQuery("");
    setMode("browse");
    setTargetId(null);
    setDraft("");
    setCaptured(null);
    setCaptureError(null);
    moveTo(null);
    if (recentKey) setRecentIds(readRecent(recentKey));
  });

  const select = (it: CommandItem) => {
    // Manage is the palette's own door: it opens a mode, it isn't a command to run.
    if (it.id === MANAGE_ID) {
      setMode("manage");
      setQuery("");
      moveTo(null);
      return;
    }
    // Settings is a list to manage, not a launcher: a row opens its settings.
    if (mode === "manage") {
      openActions(it);
      return;
    }
    if (recentKey) {
      const next = [it.id, ...readRecent(recentKey).filter((id) => id !== it.id)].slice(
        0,
        recentLimit,
      );
      writeRecent(recentKey, next);
      setRecentIds(next);
    }
    it.onSelect();
    setOpen(false);
  };

  const clearRecent = () => {
    if (recentKey) writeRecent(recentKey, []);
    setRecentIds([]);
    // The button goes away with the recents; keep focus in the palette.
    inputRef.current?.focus();
  };

  // Keep the field focused so the palette is worked from the keyboard alone; in
  // the actions mode the keys move focus between its buttons instead.
  useEffect(() => {
    if (!open) return;
    if (mode === "actions") {
      actionRefs.current[actionIndex]?.focus();
      return;
    }
    const frame = requestAnimationFrame(() => inputRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, mode, actionIndex]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    // The row's menu: arrows pick, Enter presses, Esc goes back to the list.
    if (mode === "actions") {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        setActionIndex((i) => Math.min(Math.max(i + (e.key === "ArrowDown" ? 1 : -1), 0), actions.length - 1));
      } else if (e.key === "Escape") {
        e.preventDefault();
        setMode(actionsFrom);
        setTargetId(null);
      }
      return;
    }
    // Typing an alias; the field already has the focus.
    if (mode === "alias") {
      if (e.key === "Enter") {
        e.preventDefault();
        if (target) {
          onAlias?.(target.id, draft.trim() || null);
          backToList(target.id);
        }
      } else if (e.key === "Escape") {
        e.preventDefault();
        setMode("actions");
      }
      return;
    }
    // Recording the keys that run a command: the next combination is the one.
    if (mode === "hotkey") {
      if (e.key === "Escape") {
        e.preventDefault();
        setMode("actions");
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        if (target && captured && !captureError) {
          onHotkey?.(target.id, captured);
          backToList(target.id);
        }
        return;
      }
      if (e.key === "Backspace" || e.key === "Delete") {
        e.preventDefault();
        setCaptured(null);
        setCaptureError(null);
        return;
      }
      const combo = comboOf(e.nativeEvent);
      if (combo) {
        e.preventDefault();
        setCaptured(combo);
        setCaptureError(target ? checkHotkey?.(combo, target.id) ?? null : null);
      }
      return;
    }
    // The list. Right opens the highlighted row's menu; Up and Down move, Enter runs.
    if (mode === "manage" && e.key === "Escape") {
      e.preventDefault();
      setMode("browse");
      setQuery("");
      moveTo(null);
      return;
    }
    if (e.key === "ArrowRight") {
      const it = rows[active];
      if (it && it.actions !== false) {
        e.preventDefault();
        openActions(it);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      moveActive(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      moveActive(-1);
    } else if (e.key === "Enter") {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      // Enter on a focused button (a row, Clear recent) presses that button.
      if (e.target !== inputRef.current) return;
      e.preventDefault();
      const it = rows[active];
      if (it) select(it);
    }
  };

  // Keep the cursor's row in view. Its row may not be drawn yet, so this
  // scrolls by index rather than to an element. The first row also brings
  // its group label along, which is where a new query lands: the cursor
  // returns to it and `rowEntry` changes, so this runs for every query.
  useEffect(() => {
    if (!open || rows.length === 0) return;
    if (active === 0) virtualizer.scrollToOffset(0);
    else {
      const entry = rowEntry[active];
      if (entry !== undefined) virtualizer.scrollToIndex(entry, { align: "auto" });
    }
  }, [active, open, rows.length, rowEntry, virtualizer]);

  if (!mounted) return null;

  const inList = mode === "browse" || mode === "manage";
  const inputValue = mode === "alias" ? draft : mode === "hotkey" ? (captured ?? "") : mode === "actions" ? "" : query;
  const inputPlaceholder =
    mode === "manage"
      ? "Every command, hidden ones too…"
      : mode === "alias"
        ? `Alias for “${target?.label ?? ""}”`
        : mode === "hotkey"
          ? `Press the keys for “${target?.label ?? ""}”`
          : mode === "actions"
            ? `Actions for “${target?.label ?? ""}”`
            : placeholder;
  const escLabel = mode === "browse" ? t("dismiss") : mode === "alias" || mode === "hotkey" ? "Cancel" : "Back";

  // Portaled to <body> so ancestors with transforms, filters, or fixed
  // positioning can't trap the overlay in their stacking context, and mounted
  // only while open. The chrome is two fixed siblings rather than one wrapper:
  // the backdrop spans the viewport edges but carries the scrim colour, and the
  // layer positioning the panel is inset off every edge. Both hang off
  // `PresenceGate`, so interaction releases in the same commit that starts the
  // exit rather than when it ends - `open` is already false for those frames.
  return createPortal(
    <AnimatePresence initial={false}>
      {open ? (
        <PresenceGate key="backdrop">
          {({ gate }) => (
            <motion.button
              type="button"
              aria-label={t("close")}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: PANEL_OUT }}
              transition={PANEL_IN}
              {...gate}
              onClick={() => setOpen(false)}
              // A plain dim, no full-viewport blur: it keeps the page legible
              // behind the panel and costs nothing to paint on mobile.
              className="pointer-events-auto fixed inset-0 z-[100] bg-black/25 dark:bg-black/50"
            />
          )}
        </PresenceGate>
      ) : null}

      {open ? (
        <PresenceGate key="panel-layer">
          {({ isPresent, gate }) => (
            // The layer itself never takes pointer events, so it carries
            // `inert` alone rather than the gate's pointer-events value.
            <div
              inert={!isPresent}
              className="pointer-events-none fixed inset-x-4 bottom-4 top-[18vh] z-[100] flex items-start justify-center"
            >
              <motion.div
                ref={panelRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label={t("dialog")}
                initial={{ opacity: 0, y: reduce ? 0 : -DROP_PX }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: reduce ? 0 : -DROP_PX, transition: PANEL_OUT }}
                transition={PANEL_IN}
                {...gate}
                onKeyDown={onKeyDown}
                className={cn(
                  "pointer-events-auto flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-border bg-background shadow-[0_16px_48px_-12px_rgb(0_0_0/0.25)] outline-none",
                  className,
                )}
              >
                <div className="flex items-center gap-3 border-b border-border px-4">
                  {mode === "manage" ? (
                    <button
                      type="button"
                      aria-label="Back to commands"
                      onClick={() => {
                        setMode("browse");
                        setQuery("");
                        moveTo(null);
                      }}
                      className="-ml-1 grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:opacity-80"
                    >
                      <ChevronLeft aria-hidden className="size-4" />
                    </button>
                  ) : (
                    <Search aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                  )}
                  <input
                    ref={inputRef}
                    aria-label={
                      mode === "alias"
                        ? "Alias"
                        : mode === "hotkey"
                          ? "Shortcut"
                          : mode === "actions"
                            ? "Command actions"
                            : mode === "manage"
                              ? "Search every command"
                              : "Search commands"
                    }
                    value={inputValue}
                    onChange={
                      mode === "alias"
                        ? (e) => setDraft(e.target.value)
                        : inList
                          ? (e) => setQuery(e.target.value)
                          : undefined
                    }
                    readOnly={mode === "hotkey" || mode === "actions"}
                    placeholder={inputPlaceholder}
                    role={inList ? "combobox" : "textbox"}
                    // The field only exists while the palette is open.
                    aria-expanded={inList ? true : undefined}
                    aria-controls={inList ? `${uid}-list` : undefined}
                    aria-activedescendant={
                      inList && drawnRows.has(active) ? `${uid}-opt-${active}` : undefined
                    }
                    aria-autocomplete={inList ? "list" : undefined}
                    className={cn(
                      "h-12 flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground outline-none",
                      // The palette focuses this field the moment it opens, and iOS
                      // zooms the page in on a focused field under 16px: the fixed
                      // overlay is magnified off-center - clipped leading edge, half
                      // an icon column - and the zoom outlives the palette. 16px on
                      // touch keeps the page at scale 1; pointer devices keep 14px.
                      canTouch && "text-base",
                    "active:opacity-80 disabled:opacity-50 disabled:pointer-events-none")}
                  />
                </div>
                {mode === "manage" ? (
                  <p className="m-0 border-b border-border px-4 py-1.5 text-xs text-muted-foreground">
                    All commands. Enter opens one's alias, shortcut and visibility.
                  </p>
                ) : null}
                <div
                  ref={listRef}
                  id={`${uid}-list`}
                  role="listbox"
                  aria-label={mode === "manage" ? "All commands" : t("list")}
                  hidden={!inList}
                  style={{ height: `min(${visibleHeight}px, 55vh)` }}
                  // Vertical padding lives in the virtualizer (paddingStart and
                  // paddingEnd), so its offsets match the scroll position.
                  className="overflow-y-auto overscroll-contain px-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                >
                  {rows.length === 0 ? (
                    <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
                      <span
                        aria-hidden="true"
                        className="flex size-10 items-center justify-center rounded-full border border-border"
                      >
                        <Search className="size-4" />
                      </span>
                      {mode === "manage" ? "No command matches." : emptyMessage}
                    </div>
                  ) : (
                    // One namespace per query: the highlight glides between
                    // rows while you arrow through them, but never flies across
                    // a list that just re-filtered under it.
                    <LayoutGroup id={`${uid}-${query}`}>
                    <div className="relative w-full" style={{ height: virtualizer.getTotalSize() }}>
                    {virtualizer.getVirtualItems().map((virtual) => {
                      const entry = entries[virtual.index];
                      if (!entry) return null;
                      const place = {
                        height: virtual.size,
                        transform: `translateY(${virtual.start}px)`,
                      };
                      if (entry.kind === "label") {
                        return (
                          <div
                            key={virtual.key}
                            aria-hidden
                            style={place}
                            className="absolute top-0 left-0 flex w-full items-end px-3 pb-1 text-xs font-medium text-muted-foreground"
                          >
                            {entry.group}
                          </div>
                        );
                      }
                      const { item: it, index: idx } = entry;
                      const isActive = idx === active;
                      const Icon = it.icon;
                      return (
                            <button
                              key={virtual.key}
                              type="button"
                              id={`${uid}-opt-${idx}`}
                              role="option"
                              aria-selected={isActive}
                              // Not every option is in the DOM, so each says
                              // where it sits in the whole list.
                              aria-setsize={rows.length}
                              aria-posinset={idx + 1}
                              data-index={idx}
                              style={place}
                              onMouseEnter={() => moveTo(it.id)}
                              onClick={() => select(it)}
                              className={cn(
                                "absolute top-0 left-0 isolate flex w-full items-center gap-3 rounded-lg px-3 text-left text-sm transition-colors duration-150",
                                isActive
                                  ? "text-foreground"
                                  : "text-muted-foreground",
                              "active:opacity-80 disabled:opacity-50 disabled:pointer-events-none")}
                            >
                              {isActive ? (
                                <motion.span
                                  layoutId="active"
                                  // A light tint of the text colour, not a gray fill.
                                  className="absolute inset-0 z-0 rounded-lg bg-foreground/[0.06]"
                                  transition={reduce ? { duration: 0 } : HIGHLIGHT}
                                />
                              ) : null}
                              {Icon ? (
                                <Icon aria-hidden="true" className="relative z-10 size-4 shrink-0" />
                              ) : hasIcons ? (
                                <span className="relative z-10 size-4 shrink-0" />
                              ) : null}
                              {/* Axiom: the description goes under the label, and an
                                  alias or a hiding sits beside it. */}
                              <span className="relative z-10 flex min-w-0 flex-1 flex-col">
                                <span className="flex min-w-0 items-baseline gap-1.5">
                                  <span className="truncate">{it.label}</span>
                                  {it.alias ? (
                                    <span className="shrink-0 rounded-full border border-border px-1.5 text-[11px] leading-4 text-muted-foreground">
                                      {it.alias}
                                    </span>
                                  ) : null}
                                  {it.hidden ? (
                                    <span className="shrink-0 rounded-full bg-amber-500/10 px-1.5 text-[11px] leading-4 text-amber-600 dark:text-amber-300">
                                      Hidden
                                    </span>
                                  ) : null}
                                </span>
                                {it.description ? (
                                  <span className="truncate text-xs text-muted-foreground">{it.description}</span>
                                ) : null}
                              </span>
                              {it.badge ? (
                                <span className="relative z-10 shrink-0">
                                  {it.badge}
                                </span>
                              ) : null}
                              {it.hotkey ? (
                                <kbd className={cn(KEY, "relative z-10 shrink-0 bg-background")}>
                                  {it.hotkey}
                                </kbd>
                              ) : null}
                              {mode === "manage" ? (
                                <ChevronRight aria-hidden className="relative z-10 size-4 shrink-0 text-muted-foreground" />
                              ) : null}
                            </button>
                      );
                    })}
                    </div>
                    </LayoutGroup>
                  )}
                </div>
                {/* Axiom: the row's own menu, the alias field and the shortcut
                    recorder take the list's place; the field above is the whole UI. */}
                {mode === "actions" ? (
                  <div role="menu" aria-label={`Actions for ${target?.label ?? "the command"}`} className="flex flex-col p-2">
                    {actions.map((a, i) => (
                      <button
                        key={a.id}
                        ref={(el) => {
                          actionRefs.current[i] = el;
                        }}
                        type="button"
                        role="menuitem"
                        onClick={a.run}
                        onMouseEnter={() => setActionIndex(i)}
                        className={cn(
                          "flex h-9 w-full items-center rounded-lg px-3 text-left text-sm outline-none transition-colors duration-150",
                          i === actionIndex ? "bg-foreground/[0.06] text-foreground" : "text-muted-foreground",
                        )}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                ) : null}
                {mode === "alias" ? (
                  <p className="m-0 px-4 pb-4 text-xs text-muted-foreground">
                    Type a word to find this command by. Empty removes the alias.
                  </p>
                ) : null}
                {mode === "hotkey" ? (
                  <div className="flex flex-col gap-1 px-4 pb-4 text-sm">
                    <p className="m-0 font-medium text-foreground">{captured ?? "Press the keys…"}</p>
                    <p className={cn("m-0 text-xs", captureError ? "text-amber-600 dark:text-amber-300" : "text-muted-foreground")} aria-live="polite">
                      {captureError ?? "Alt or Ctrl with a key; Backspace clears it, Enter saves it."}
                    </p>
                  </div>
                ) : null}
                {/* Key hints for keyboards, and Clear recent. The button sits
                    here rather than in the list, which may only hold options.
                    It stays while you type, so the footer never comes and
                    goes under a touch keyboard. */}
                {canTouch && recentItems.length === 0 && mode === "browse" ? null : (
                  <div className="flex h-10 shrink-0 items-center gap-4 border-t border-border px-4 text-xs text-muted-foreground">
                    {inList ? (
                      canTouch ? null : (
                        <>
                          <span aria-hidden="true" className="inline-flex items-center gap-1.5">
                            <kbd className={KEY}>↑</kbd>
                            <kbd className={KEY}>↓</kbd>
                            {t("navigate")}
                          </span>
                          <span aria-hidden="true" className="inline-flex items-center gap-1.5">
                            <kbd className={KEY}>↵</kbd>
                            {mode === "manage" ? "Edit" : t("select")}
                          </span>
                          {mode === "browse" ? (
                            <span aria-hidden="true" className="inline-flex items-center gap-1.5">
                              <kbd className={KEY}>→</kbd>
                              Actions
                            </span>
                          ) : null}
                        </>
                      )
                    ) : (
                      <span aria-hidden="true" className="inline-flex items-center gap-1.5">
                        {mode === "actions" ? (
                          <>
                            <kbd className={KEY}>↑</kbd>
                            <kbd className={KEY}>↓</kbd>
                            {t("navigate")}
                            <kbd className={KEY}>↵</kbd>
                            {t("select")}
                          </>
                        ) : (
                          <>
                            <kbd className={KEY}>↵</kbd>
                            Save
                          </>
                        )}
                      </span>
                    )}
                    <span className="ml-auto inline-flex items-center gap-4">
                      {mode === "browse" && recentItems.length ? (
                        <button
                          type="button"
                          onClick={clearRecent}
                          className="-mx-2 rounded-full px-2 py-1 outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring active:opacity-80 disabled:opacity-50 disabled:pointer-events-none motion-reduce:transition-none"
                        >
                          {t("clearRecent")}
                        </button>
                      ) : null}
                      {canTouch ? null : (
                        <span aria-hidden="true" className="inline-flex items-center gap-1.5">
                          <kbd className={KEY}>Esc</kbd>
                          {escLabel}
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </motion.div>
            </div>
          )}
        </PresenceGate>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
