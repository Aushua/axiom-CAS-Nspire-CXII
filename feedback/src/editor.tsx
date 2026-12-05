// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The box for a post's description, a comment or a reply. What it holds and sends is Markdown, written
 * either as formatted text (TipTap) or as its source, for anyone who already has Markdown to paste
 * (Show Markdown, remembered in this browser). The toolbar works in both: on formatted text it
 * formats the selection, and on the source it wraps the selection in the syntax.
 */
import { useEffect, useRef, useState, type FormEvent } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Markdown } from "@tiptap/markdown";
import { Placeholder } from "@tiptap/extensions";
import { Bold, Code, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Strikethrough, type LucideIcon } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Tooltip } from "@/components/motion/tooltip";
import { cn } from "@/lib/utils";
import { FIELD } from "./ui";

type Tool = {
  id: string;
  label: string;
  icon: LucideIcon;
  /** Formats the selection in the formatted editor. */
  rich: (e: Editor) => void;
  active: (e: Editor) => boolean;
  /** On the source: wrap the selection in this, or put this before each selected line. */
  wrap?: string;
  line?: string;
};

const TOOLS: Tool[] = [
  { id: "h2", label: "Heading", icon: Heading2, line: "## ", rich: (e) => e.chain().focus().toggleHeading({ level: 2 }).run(), active: (e) => e.isActive("heading", { level: 2 }) },
  { id: "h3", label: "Subheading", icon: Heading3, line: "### ", rich: (e) => e.chain().focus().toggleHeading({ level: 3 }).run(), active: (e) => e.isActive("heading", { level: 3 }) },
  { id: "bold", label: "Bold (Ctrl+B)", icon: Bold, wrap: "**", rich: (e) => e.chain().focus().toggleBold().run(), active: (e) => e.isActive("bold") },
  { id: "italic", label: "Italic (Ctrl+I)", icon: Italic, wrap: "_", rich: (e) => e.chain().focus().toggleItalic().run(), active: (e) => e.isActive("italic") },
  { id: "strike", label: "Strikethrough", icon: Strikethrough, wrap: "~~", rich: (e) => e.chain().focus().toggleStrike().run(), active: (e) => e.isActive("strike") },
  { id: "bullet", label: "Bulleted list", icon: List, line: "- ", rich: (e) => e.chain().focus().toggleBulletList().run(), active: (e) => e.isActive("bulletList") },
  { id: "ordered", label: "Numbered list", icon: ListOrdered, line: "1. ", rich: (e) => e.chain().focus().toggleOrderedList().run(), active: (e) => e.isActive("orderedList") },
  {
    id: "code",
    label: "Code",
    icon: Code,
    wrap: "`",
    // Within one paragraph it's inline code; across several, a code block.
    rich: (e) => (e.state.selection.$from.sameParent(e.state.selection.$to) && !e.isActive("codeBlock") ? e.chain().focus().toggleCode().run() : e.chain().focus().toggleCodeBlock().run()),
    active: (e) => e.isActive("code") || e.isActive("codeBlock"),
  },
  { id: "quote", label: "Quote", icon: Quote, line: "> ", rich: (e) => e.chain().focus().toggleBlockquote().run(), active: (e) => e.isActive("blockquote") },
];

/** The source with `tool` applied to the selection [a, b): the new text and the selection to put back. */
export function applySource(text: string, a: number, b: number, tool: { wrap?: string; line?: string }): [string, number, number] {
  if (tool.wrap) {
    const w = tool.wrap;
    return [text.slice(0, a) + w + text.slice(a, b) + w + text.slice(b), a + w.length, b + w.length];
  }
  const start = text.lastIndexOf("\n", a - 1) + 1;
  const lines = text
    .slice(start, b)
    .split("\n")
    .map((l, i) => (tool.line === "1. " ? `${i + 1}. ` : tool.line) + l)
    .join("\n");
  return [text.slice(0, start) + lines + text.slice(b), start, start + lines.length];
}

/** A typed address as a link: https:// added when it has no scheme, and nothing but web and mail links. */
export function linkHref(typed: string): string | null {
  const t = typed.trim();
  if (!t) return null;
  const href = /^[a-z][\w+.-]*:/i.test(t) ? t : `https://${t}`;
  return /^(https?:|mailto:)/i.test(href) ? href : null;
}

const SOURCE_PREF = "axiom-feedback-source";

/** How formatted text looks while it's written; close to how Prose shows it once it's posted. */
const RICH =
  "flex-1 px-3 py-2 text-[14px] outline-none [&_p+*]:mt-2 [&_*+p]:mt-2 [&_h2]:text-[18px] [&_h2]:font-semibold [&_h2]:text-neutral-50 [&_h3]:text-[16px] [&_h3]:font-semibold [&_h3]:text-neutral-50 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_blockquote]:border-l-2 [&_blockquote]:border-white/20 [&_blockquote]:pl-3 [&_blockquote]:text-neutral-400 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_code]:font-mono [&_code]:text-[0.9em] [&_pre]:rounded-lg [&_pre]:bg-white/[0.06] [&_pre]:p-3 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_a]:text-focus [&_a]:underline [&_.is-editor-empty:first-child]:before:pointer-events-none [&_.is-editor-empty:first-child]:before:float-left [&_.is-editor-empty:first-child]:before:h-0 [&_.is-editor-empty:first-child]:before:text-neutral-400 [&_.is-editor-empty:first-child]:before:content-[attr(data-placeholder)]";

export default function MarkdownEditor({
  value,
  onChange,
  label,
  placeholder,
  rows = 4,
  maxLength,
  autoFocus,
  disabled,
  onSubmit,
  onCancel,
  onImages,
}: {
  value: string;
  onChange: (md: string) => void;
  label: string;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Ctrl+Enter (⌘+Enter on a Mac). */
  onSubmit?: () => void;
  /** Escape. */
  onCancel?: () => void;
  /** The picture button attaches pictures; without this there's no button. */
  onImages?: (list: FileList) => void;
}) {
  const [source, setSource] = useState(() => localStorage.getItem(SOURCE_PREF) === "1");
  const [linking, setLinking] = useState<string | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const images = useRef<HTMLInputElement>(null);
  // What the editor last said, so a value from outside (cleared after posting) can be told from its own.
  const emitted = useRef(value);
  const submit = useRef(onSubmit);
  submit.current = onSubmit;

  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, underline: false, link: { openOnClick: false, autolink: true } }),
      Markdown,
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    content: value,
    contentType: "markdown",
    autofocus: autoFocus && !source ? "end" : false,
    editable: !disabled,
    onUpdate: ({ editor: e }) => {
      emitted.current = e.isEmpty ? "" : e.getMarkdown();
      onChange(emitted.current);
    },
    editorProps: {
      attributes: { role: "textbox", "aria-multiline": "true", "aria-label": label, class: RICH },
      // Before TipTap's own keys, where Ctrl+Enter is a line break.
      handleKeyDown: (_, e) => {
        if (e.key !== "Enter" || !(e.ctrlKey || e.metaKey) || !submit.current) return false;
        submit.current();
        return true;
      },
    },
  });
  const active = useEditorState({ editor, selector: ({ editor: e }) => (e ? TOOLS.filter((t) => t.active(e)).map((t) => t.id).concat(e.isActive("link") ? ["link"] : []) : []) }) ?? [];

  useEffect(() => {
    if (!editor || source || value === emitted.current) return;
    emitted.current = value;
    editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [editor, value, source]);
  useEffect(() => editor?.setEditable(!disabled), [editor, disabled]);

  const toggleSource = () => {
    localStorage.setItem(SOURCE_PREF, source ? "0" : "1");
    setSource(!source);
    setLinking(null);
    requestAnimationFrame(() => (source ? editor?.commands.focus("end") : area.current?.focus()));
  };

  /** Changes the source and puts the selection back where `apply` says, as typing would. */
  const editSource = ([text, a, b]: [string, number, number]) => {
    onChange(text);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(a, b);
    });
  };

  const use = (t: Tool) => {
    if (!source) return editor && t.rich(editor);
    const el = area.current;
    if (el) editSource(applySource(value, el.selectionStart, el.selectionEnd, t));
  };

  const startLink = () => {
    if (!source && editor?.isActive("link")) return editor.chain().focus().extendMarkRange("link").unsetLink().run();
    setLinking("");
  };
  const applyLink = (e: FormEvent) => {
    e.preventDefault();
    const href = linkHref(linking ?? "");
    setLinking(null);
    if (!href) return;
    if (source) {
      const el = area.current;
      if (!el) return;
      const text = value.slice(el.selectionStart, el.selectionEnd) || href;
      const md = `[${text}](${href})`;
      return editSource([value.slice(0, el.selectionStart) + md + value.slice(el.selectionEnd), el.selectionStart + 1, el.selectionStart + 1 + text.length]);
    }
    if (!editor) return;
    if (editor.state.selection.empty) editor.chain().focus().insertContent({ type: "text", text: href, marks: [{ type: "link", attrs: { href } }] }).run();
    else editor.chain().focus().extendMarkRange("link").setLink({ href }).run();
  };

  const toolButton = (id: string, label: string, Icon: LucideIcon, onClick: () => void) => (
    <Tooltip key={id} content={label} side="top">
    <button
      type="button"
      aria-label={label}
      aria-pressed={!source && id !== "image" ? active.includes(id) : undefined}
      disabled={disabled}
      // Keeps the selection in the text while the button is pressed.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className="grid size-7 shrink-0 place-items-center rounded-[4px] text-neutral-400 transition-colors hover:bg-muted hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-focus active:opacity-80 disabled:opacity-50 aria-pressed:bg-muted aria-pressed:text-neutral-50"
    >
      <Icon size={14} aria-hidden />
    </button>
    </Tooltip>
  );

  return (
    <div
      className="min-w-0 rounded-md border border-border bg-background transition-colors focus-within:border-white/25 hover:border-white/20"
      onKeyDown={(e) => {
        if (e.key === "Escape" && onCancel && linking === null) onCancel();
      }}
    >
      <div role="toolbar" aria-label="Formatting" className="flex items-center gap-0.5 overflow-x-auto border-b border-border px-1 py-1">
        {TOOLS.map((t) => toolButton(t.id, t.label, t.icon, () => use(t)))}
        {toolButton("link", "Link", Link2, startLink)}
        {onImages && toolButton("image", "Attach a picture", ImagePlus, () => images.current?.click())}
        <button
          type="button"
          onClick={toggleSource}
          aria-pressed={source}
          className="ml-auto h-7 shrink-0 rounded-[4px] px-2 text-[12px] font-medium whitespace-nowrap text-neutral-400 transition-colors hover:bg-muted hover:text-neutral-100 focus-visible:outline-2 focus-visible:outline-focus active:opacity-80 aria-pressed:text-neutral-100"
        >
          {source ? "Show formatting" : "Show Markdown"}
        </button>
      </div>
      {linking !== null && (
        <form onSubmit={applyLink} className="flex items-center gap-2 border-b border-border px-3 py-2">
          <label className="flex flex-1 items-center gap-2 text-[13px] text-neutral-400">
            Link
            <input
              autoFocus
              value={linking}
              onChange={(e) => setLinking(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), setLinking(null))}
              placeholder="https://"
              inputMode="url"
              className={cn(FIELD, "h-8 flex-1 py-1 text-[14px]")}
            />
          </label>
          <Button type="submit" size="sm" variant="secondary" className="rounded-md">
            Add link
          </Button>
        </form>
      )}
      <div style={{ minHeight: `calc(${rows} * 1.65em + 1rem)` }} className="flex flex-col text-[14px] leading-[1.65] text-neutral-100">
        <EditorContent editor={editor} hidden={source} className="flex min-h-[inherit] flex-col" />
        {source && (
          <textarea
            ref={area}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (!(e.ctrlKey || e.metaKey)) return;
              const tool = TOOLS.find((t) => t.id === (e.key === "b" ? "bold" : e.key === "i" ? "italic" : ""));
              if (tool) use(tool);
              if (e.key === "Enter" && onSubmit) onSubmit();
              if (tool || (e.key === "Enter" && onSubmit)) e.preventDefault();
            }}
            autoFocus={autoFocus}
            aria-label={`${label} (Markdown)`}
            placeholder={placeholder}
            maxLength={maxLength}
            disabled={disabled}
            spellCheck
            className="min-h-[inherit] w-full resize-y bg-transparent px-3 py-2 font-mono text-[13px] outline-none placeholder:font-sans placeholder:text-neutral-400"
          />
        )}
      </div>
      {onImages && (
        <input
          ref={images}
          type="file"
          multiple
          hidden
          accept=".png,.jpg,.jpeg,.gif,.webp"
          onChange={(e) => {
            if (e.target.files) onImages(e.target.files);
            e.target.value = "";
          }}
        />
      )}
    </div>
  );
}
