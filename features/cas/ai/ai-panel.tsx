// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The assistant beside the calculator: a drawer from the header button. The
 * calculator stays in view (it moves aside on wide windows), so there's no
 * live view here; AI mode (the expand button) has it.
 */
import { Maximize2Icon, MinusIcon, Settings2Icon, SquarePenIcon, XIcon } from "lucide-react";

import { Button } from "@/components/motion/button/base";
import { Tooltip } from "@/components/motion/tooltip";
import { modelName, modelOf, PROVIDERS, configured } from "./agent";
import { AssistantChat, chatBusy, type Assistant, type DocInfo } from "./assistant";
import type { DocActions } from "../addons/api";
import { FloatingPanel, useMinimize } from "../addons/kit/panel";
import { ThreadMenu } from "./thread-list";

/** A header icon button: beUI's ghost button with its name in a beUI tooltip. */
export function HeaderAction({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip content={label} side="bottom">
      <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} className="[&_svg]:size-4">
        {children}
      </Button>
    </Tooltip>
  );
}

export function AiPanel({
  open,
  onClose,
  onImmersive,
  onSettings,
  assistant,
  doc,
  info,
}: {
  open: boolean;
  onClose: () => void;
  onImmersive: () => void;
  onSettings: () => void;
  assistant: Assistant;
  doc: DocActions;
  /** The open document: page names in replies link to its pages, and a reply's changes can be undone, while it's this chat's own. */
  info: DocInfo;
}) {
  const { config, chat } = assistant;
  const minimize = useMinimize();
  return (
    <FloatingPanel open={open} label="Assistant" tall maxWidth={960} onEscape={() => !chatBusy(chat) && onClose()}>
      <header className="flex items-center gap-0.5 border-b border-white/[0.06] py-2.5 pr-2 pl-4">
        <div className="mr-auto min-w-0">
          <div className="text-sm font-semibold tracking-[-0.01em]">Assistant</div>
          <div className="truncate text-xs text-muted-foreground">
            {configured(config) ? `${PROVIDERS[config.provider].label} · ${modelName(modelOf(config))}` : "Not set up"}
          </div>
        </div>
        <ThreadMenu assistant={assistant} />
        <HeaderAction label="New chat" onClick={assistant.newChat}>
          <SquarePenIcon />
        </HeaderAction>
        <HeaderAction label="AI mode" onClick={onImmersive}>
          <Maximize2Icon />
        </HeaderAction>
        <HeaderAction label="Assistant settings" onClick={onSettings}>
          <Settings2Icon />
        </HeaderAction>
        <HeaderAction label="Minimise assistant" onClick={minimize}>
          <MinusIcon />
        </HeaderAction>
        <HeaderAction label="Close assistant" onClick={onClose}>
          <XIcon />
        </HeaderAction>
      </header>
      <AssistantChat assistant={assistant} onSettings={onSettings} info={info} doc={doc} />
    </FloatingPanel>
  );
}
