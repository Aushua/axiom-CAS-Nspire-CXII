// SPDX-License-Identifier: GPL-3.0-or-later
/** A post's description or a comment drawn as Markdown, loaded only once one is shown (ui.tsx's Prose). */
import { defaultRehypePlugins, type StreamdownProps } from "streamdown";
import { Markdown } from "@/components/markdown";
import { cn } from "@/lib/utils";

type Plugins = NonNullable<StreamdownProps["rehypePlugins"]>;
const [harden] = defaultRehypePlugins.harden as unknown as [Plugins[number]];
/**
 * Markdown from strangers: sanitized, raw HTML shown as text (Streamdown's `raw` is left out), and
 * pictures only from the board's own attachments, so a post can't load a tracking pixel from elsewhere.
 */
const SAFE: Plugins = [
  defaultRehypePlugins.sanitize!,
  [harden, { defaultOrigin: location.origin, allowedLinkPrefixes: ["*"], allowedImagePrefixes: [`${location.origin}/api/files/`], allowDataImages: false }],
] as Plugins;

export default function Prose({ text, className }: { text: string; className?: string }) {
  return (
    <Markdown rehypePlugins={SAFE} className={cn("[&_a]:text-focus", className)}>
      {text}
    </Markdown>
  );
}
