// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The Assistant as an add-on (addons/registry.ts): the one way into ai/, so
 * the chat, AI mode, its prompts and the AI SDK download only once a student
 * installs it. The shell lends it the calculator, the open document and its
 * two surfaces (addons/api.ts); everything else lives here.
 */
import * as React from "react";
import { AnimatePresence } from "motion/react";
import type { AddonProps } from "../addons/api";
import { AiMode } from "./ai-mode";
import { AiPanel } from "./ai-panel";
import { AssistantSettings, useAssistant, type DocInfo } from "./assistant";
import { ownsOpenDoc } from "./threads";
import { registerWebMcp } from "./webmcp";

export default function AssistantAddon({ surface, setSurface, host, binding, doc, info, onLiveSlot }: AddonProps) {
  // The registry grants all of these (calculator, documents, page).
  const assistant = useAssistant(host!, binding!);
  const [settings, setSettings] = React.useState(false);
  const openSettings = React.useCallback(() => setSettings(true), []);
  // The assistant's settings can stop offering the tools to browser agents; turning it back on offers them again.
  const shareTools = assistant.config.webmcp !== false;
  React.useEffect(() => (shareTools ? registerWebMcp(host!) : undefined), [host, shareTools]);
  // Back in AI mode with nothing open (a reload, say): the open chat's document comes back.
  React.useEffect(() => {
    if (surface === "page" && !info!.docShown && assistant.thread.doc) void binding!().restore(assistant.thread);
  }, [surface, assistant.thread.id, Boolean(assistant.thread.doc)]); // eslint-disable-line react-hooks/exhaustive-deps
  // The chat is memoised (it lagged every keypress), so what it's given only changes when its fields do.
  const i = info!;
  const open = ownsOpenDoc(i.owner, assistant.thread.id, i.docShown || !i.scratch);
  const docInfo = React.useMemo<DocInfo>(
    () => ({ open, title: i.title, pages: i.pages, dirty: i.dirty, saved: i.saved, highlights: i.highlights }),
    [open, i.title, i.pages, i.dirty, i.saved, i.highlights],
  );
  return (
    <>
      <AiPanel open={surface === "panel"} onClose={() => setSurface("off")} onImmersive={() => setSurface("page")} onSettings={openSettings} assistant={assistant} doc={doc!} info={docInfo} />
      <AnimatePresence>
        {surface === "page" && (
          <AiMode
            key="ai-mode"
            assistant={assistant}
            info={docInfo}
            doc={doc!}
            onExit={() => setSurface("panel")}
            onSettings={openSettings}
            onLiveSlot={onLiveSlot!}
            onSaveAs={doc!.saveAs}
          />
        )}
      </AnimatePresence>
      <AssistantSettings open={settings} onOpenChange={setSettings} config={assistant.config} setConfig={assistant.setConfig} onDeleteAll={assistant.removeAll} />
    </>
  );
}
