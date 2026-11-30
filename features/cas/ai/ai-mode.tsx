// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * AI mode: the calculator steps away and the chat takes the page. While the
 * agent works, its reply shows the calculator's screen live (and hands-off);
 * the document it makes can be saved, downloaded as .tns, or opened in the
 * calculator from here.
 */
import * as React from "react";
import { motion } from "motion/react";
import { CalculatorIcon, ChevronDownIcon, DownloadIcon, FileIcon, PanelLeftIcon, SaveIcon, Settings2Icon, SquarePenIcon } from "lucide-react";

import { Button } from "@/components/motion/button/base";
import { StatefulButton } from "@/components/motion/button/stateful";
import { CenterMorphModal, CenterMorphModalContent } from "@/components/motion/center-morph-modal";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/motion/dropdown-menu";
import { Input } from "@/components/motion/input";
import { AssistantChat, chatBusy, type Assistant, type DocInfo } from "./assistant";
import type { DocActions } from "../addons/api";
import { HeaderAction } from "./ai-panel";
import { ThreadSidebar } from "./thread-list";


export function AiMode({
  assistant,
  info,
  doc,
  onExit,
  onSettings,
  onLiveSlot,
  onSaveAs,
}: {
  assistant: Assistant;
  info: DocInfo;
  doc: DocActions;
  onExit: () => void;
  onSettings: () => void;
  onLiveSlot: (el: HTMLDivElement | null) => void;
  onSaveAs: (name: string) => Promise<void>;
}) {
  const [naming, setNaming] = React.useState(false);
  const [name, setName] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  // The chat list starts open where there's room for it beside the chat.
  const [chats, setChats] = React.useState(() => window.matchMedia("(min-width: 768px)").matches);
  const { chat } = assistant;
  const busy = chatBusy(chat);
  // Memoised so the chat (memoised too) doesn't redraw on every calculator key.
  const actions = React.useMemo<DocActions>(() => {
    const save = () => {
      if (info.saved) doc.save();
      else {
        setName(info.title === "Untitled" ? "" : info.title);
        setNaming(true);
      }
    };
    return { ...doc, save };
  }, [doc, info.saved, info.title]);
  return (
    <motion.div
      // The page comes forward a touch as it fades in, and steps back faster as it goes. Its content is
      // already in place: one entrance for the whole view, nothing inside it staggers.
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1, transition: { type: "spring", duration: 0.45, bounce: 0 } }}
      exit={{ opacity: 0, scale: 0.985, transition: { duration: 0.18, ease: [0.23, 1, 0.32, 1] } }}
      className="dark fixed inset-0 z-40 flex flex-col bg-background font-sans text-foreground"
      role="region"
      aria-label="AI mode"
    >
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-72 bg-[radial-gradient(40rem_16rem_at_50%_-4rem,rgba(90,174,230,0.10),transparent_70%)]" />
      <header className="relative flex items-center gap-1 px-3 py-3 sm:px-6">
        <HeaderAction label={chats ? "Hide chats" : "Show chats"} onClick={() => setChats((o) => !o)}>
          <PanelLeftIcon />
        </HeaderAction>
        <div className="mr-auto flex items-center gap-2">
          <span className="text-[17px] font-semibold tracking-[-0.019em]">Axiom</span>
          <span className="hidden rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-muted-foreground sm:inline">AI mode</span>
        </div>
        {info.open && (
          <DropdownMenu>
            <DropdownMenuTrigger>
              <Button variant="ghost" size="sm" className="max-w-36 gap-1.5 sm:max-w-56 [&_svg]:size-4 [&_svg]:shrink-0">
                <FileIcon />
                <span className="truncate">
                  {info.dirty ? "*" : ""}
                  {info.title}
                </span>
                <ChevronDownIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="truncate">{info.pages.join(" · ") || "No pages yet"}</DropdownMenuLabel>
              <DropdownMenuItem onSelect={doc.open}>
                <CalculatorIcon className="size-4" />
                Open in the calculator
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={actions.save} disabled={busy}>
                <SaveIcon className="size-4" />
                {info.saved ? "Save" : "Save to My Documents…"}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={doc.download}>
                <DownloadIcon className="size-4" />
                Download .tns
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        <HeaderAction label="New chat" onClick={assistant.newChat}>
          <SquarePenIcon />
        </HeaderAction>
        <HeaderAction label="Assistant settings" onClick={onSettings}>
          <Settings2Icon />
        </HeaderAction>
        <Button variant="outline" size="sm" className="ml-1" onClick={onExit} aria-label="Back to the calculator">
          <CalculatorIcon className="size-4" />
          <span className="hidden sm:inline">Calculator</span>
        </Button>
      </header>
      <div className="relative flex min-h-0 flex-1">
        <ThreadSidebar assistant={assistant} open={chats} onOpenChange={setChats} />
        <AssistantChat assistant={assistant} immersive onSettings={onSettings} onLiveSlot={onLiveSlot} info={info} doc={actions} className="min-w-0" />
      </div>
      <CenterMorphModal open={naming} onOpenChange={setNaming}>
        <CenterMorphModalContent ariaLabel="Save to My Documents" showCloseButton className="dark max-w-sm font-sans text-foreground">
          <form
            className="grid gap-4 p-5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim()) return;
              setSaving(true);
              await onSaveAs(name.trim());
              setSaving(false);
              setNaming(false);
            }}
          >
            <div className="pr-8">
              <h2 className="text-base font-semibold">Save to My Documents</h2>
              <p className="mt-1 text-sm text-muted-foreground">It&apos;s kept in this browser, with your other documents.</p>
            </div>
            <Input autoFocus aria-label="File name" placeholder="File name" value={name} onChange={setName} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="ghost" size="sm" onClick={() => setNaming(false)}>
                Cancel
              </Button>
              <StatefulButton type="submit" size="sm" state={saving ? "loading" : "idle"} loadingText="Saving" disabled={!name.trim()}>
                Save
              </StatefulButton>
            </div>
          </form>
        </CenterMorphModalContent>
      </CenterMorphModal>
    </motion.div>
  );
}
