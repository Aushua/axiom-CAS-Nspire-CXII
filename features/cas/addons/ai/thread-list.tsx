// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The assistant's past chats: AI mode's sidebar (beUI's Drawer on narrow
 * screens) and the panel's history (a beUI Popover) share one list, where a
 * chat is opened, renamed in place, or deleted with beUI's DeleteButton,
 * which asks for its tick itself.
 */
import * as React from "react";
import { AnimatePresence, motion, useReducedMotionConfig } from "motion/react";
import { HistoryIcon, PencilIcon, SquarePenIcon } from "lucide-react";

import { Button } from "@/components/motion/button/base";
import { DeleteButton } from "@/components/motion/delete-button";
import { Drawer } from "@/components/motion/drawer";
import { Input } from "@/components/motion/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/motion/popover";
import { Tooltip } from "@/components/motion/tooltip";
import { cn } from "@/lib/utils";
import { chatBusy, type Assistant } from "./assistant";
import type { Thread } from "./threads";

/** A chat's name; when it changes (renamed, or the model's title arriving) the new one fades in over the old. */
function Title({ text }: { text: string }) {
  const [first] = React.useState(text);
  return (
    <span key={text} className={cn("block truncate", text !== first && "ui-fade")}>
      {text}
    </span>
  );
}

/** Shown on hover or focus, and kept while a delete is asking (its focus stays inside). */
const ROW_ACTION = "opacity-0 group-hover/thread:opacity-100 focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:opacity-100";

function ThreadList({ assistant, onPicked }: { assistant: Assistant; onPicked?: () => void }) {
  const { threads, thread, switchTo, rename, remove, chat } = assistant;
  const busy = chatBusy(chat);
  const [editing, setEditing] = React.useState<string | null>(null);
  const [name, setName] = React.useState("");
  if (!threads.length) return <p className="px-3 py-6 text-center text-xs text-muted-foreground">Your chats will be kept here, in this browser.</p>;
  const done = (t: Thread) => {
    rename(t.id, name);
    setEditing(null);
  };
  return (
    <ul aria-label="Chats" className="relative flex flex-col gap-0.5">
      {/* Chats that are there when the list opens are just there; a new one comes in, a deleted one goes
          while the rest close the gap, and one that moves to the top slides there. */}
      <AnimatePresence initial={false} mode="popLayout">
        {threads.map((t) => (
          <motion.li
            key={t.id}
            layout="position"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.15, ease: [0.23, 1, 0.32, 1] } }}
            transition={{ type: "spring", duration: 0.35, bounce: 0 }}
            className={cn(
              "group/thread flex items-center gap-0.5 rounded-xl pr-1 transition-colors duration-150 hover:bg-white/[0.04]",
              t.id === thread.id && "bg-white/[0.07] hover:bg-white/[0.07]",
            )}
          >
            {editing === t.id ? (
              <form
                className="min-w-0 flex-1 p-0.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  done(t);
                }}
              >
                <Input
                  autoFocus
                  aria-label="Chat name"
                  value={name}
                  classNames={{ input: "h-7" }}
                  onChange={setName}
                  onBlur={() => done(t)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      // Cancels the rename only, not the panel or menu around it.
                      e.preventDefault();
                      e.stopPropagation();
                      setEditing(null);
                    }
                  }}
                />
              </form>
            ) : (
              <>
                <button
                  type="button"
                  aria-current={t.id === thread.id ? "true" : undefined}
                  disabled={busy && t.id !== thread.id}
                  title={t.title}
                  onClick={() => {
                    void switchTo(t.id);
                    onPicked?.();
                  }}
                  className="min-w-0 flex-1 truncate rounded-xl px-2.5 py-1.5 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50 active:opacity-80"
                >
                  <Title text={t.title} />
                </button>
                <Tooltip content="Rename" side="top">
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Rename "${t.title}"`}
                    className={cn("size-7 [&_svg]:size-3.5", ROW_ACTION)}
                    onClick={() => {
                      setName(t.title);
                      setEditing(t.id);
                    }}
                  >
                    <PencilIcon />
                  </Button>
                </Tooltip>
                <span className={ROW_ACTION}>
                  <DeleteButton
                    disabled={busy && t.id === thread.id}
                    className="scale-90"
                    labels={{ delete: `Delete "${t.title}"`, confirm: "Delete this chat from this browser", cancel: "Keep it", deleting: "Deleting", deleted: "Deleted" }}
                    onDelete={() => remove(t.id)}
                  />
                </span>
              </>
            )}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

/** The panel's history: a beUI popover of past chats. */
export function ThreadMenu({ assistant }: { assistant: Assistant }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen} side="bottom" align="end" sideOffset={6}>
      <PopoverTrigger>
        <Button variant="ghost" size="icon" aria-label="Chat history" className="[&_svg]:size-4">
          <HistoryIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="dark max-h-96 w-72 overflow-y-auto p-1 font-sans text-foreground">
        <ThreadList assistant={assistant} onPicked={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

const WIDE = "(min-width: 768px)";
function useWide() {
  return React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE);
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia(WIDE).matches,
  );
}

/** AI mode's sidebar: beside the chat on a wide screen (it folds away), beUI's drawer from the left on a narrow one. */
export function ThreadSidebar({ assistant, open, onOpenChange }: { assistant: Assistant; open: boolean; onOpenChange: (o: boolean) => void }) {
  const wide = useWide();
  const reduce = useReducedMotionConfig();
  const body = (
    <>
      <Button
        variant="ghost"
        size="sm"
        className="mb-1 justify-start [&_svg]:size-4"
        disabled={chatBusy(assistant.chat)}
        onClick={() => {
          assistant.newChat();
          if (!wide) onOpenChange(false);
        }}
      >
        <SquarePenIcon />
        New chat
      </Button>
      <ThreadList assistant={assistant} onPicked={wide ? undefined : () => onOpenChange(false)} />
    </>
  );
  return wide ? (
    // Folds away beside the chat: its width opens (there's no transform that makes room), while
    // its content, at a fixed width, slides with it rather than rewrapping.
    <AnimatePresence initial={false}>
      {open && (
        <motion.nav
          key="chats"
          aria-label="Chats"
          initial={{ width: 0, opacity: 0 }}
          animate={{ width: 256, opacity: 1 }}
          exit={{ width: 0, opacity: 0 }}
          transition={reduce ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0 }}
          className="relative shrink-0 overflow-hidden border-r border-white/[0.06]"
        >
          <div className="flex h-full w-64 flex-col overflow-y-auto px-2 py-2">{body}</div>
        </motion.nav>
      )}
    </AnimatePresence>
  ) : (
    <Drawer open={open} onOpenChange={onOpenChange} side="left" ariaLabel="Chats" className="dark w-72 max-w-[85vw] font-sans text-foreground">
      <div className="flex h-full flex-col overflow-y-auto px-2 py-3">
        <h2 className="px-2.5 pb-2 text-sm font-semibold">Chats</h2>
        {body}
      </div>
    </Drawer>
  );
}
