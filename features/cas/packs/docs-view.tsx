// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * A pack's docs, drawn from its Markdown: headings, paragraphs, lists,
 * tables, **bold**, *italic* and `code`. Only text: no links, images or HTML,
 * so a pack's docs can't load anything from anywhere (nothing leaves the
 * browser) or put anything on the page but words.
 */
import { Fragment, type ReactNode } from "react";

function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*|\[([^\]]+)\]\([^)]*\)/g;
  let at = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    if (m.index > at) out.push(s.slice(at, m.index));
    const k = out.length;
    if (m[1] !== undefined) out.push(<code key={k} className="rounded bg-white/[0.07] px-1 font-mono text-[0.92em]">{m[1]}</code>);
    else if (m[2] !== undefined) out.push(<strong key={k}>{m[2]}</strong>);
    else if (m[3] !== undefined) out.push(<em key={k}>{m[3]}</em>);
    // A link keeps its words, not its address.
    else out.push(<Fragment key={k}>{m[4]}</Fragment>);
    at = m.index + m[0].length;
  }
  if (at < s.length) out.push(s.slice(at));
  return out;
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function DocsView({ text }: { text: string }) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: ReactNode[] = [];
  for (let i = 0; i < lines.length; ) {
    const line = lines[i]!;
    const k = blocks.length;
    if (!line.trim()) {
      i++;
    } else if (/^```/.test(line)) {
      const body: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]!); i++) body.push(lines[i]!);
      i++;
      blocks.push(<pre key={k} className="overflow-x-auto rounded-lg bg-black/30 p-2 font-mono text-xs leading-relaxed">{body.join("\n")}</pre>);
    } else if (/^#{1,6}\s/.test(line)) {
      const level = /^#+/.exec(line)![0].length;
      blocks.push(<p key={k} className={level <= 2 ? "text-sm font-semibold" : "text-[13px] font-medium"}>{inline(line.replace(/^#+\s*/, ""))}</p>);
      i++;
    } else if (/^\s*\|/.test(line)) {
      const rows: string[][] = [];
      for (; i < lines.length && /^\s*\|/.test(lines[i]!); i++) if (!/^\s*\|[\s|:-]+\|?\s*$/.test(lines[i]!)) rows.push(cells(lines[i]!));
      blocks.push(
        <div key={k} className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className={ri === 0 ? "text-muted-foreground" : "border-t border-white/[0.06]"}>
                  {r.map((c, ci) => (
                    <td key={ci} className="py-1 pr-3 align-top">
                      {inline(c)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
    } else if (/^\s*([-*]|\d+\.)\s/.test(line)) {
      const items: string[] = [];
      for (; i < lines.length && /^\s*([-*]|\d+\.)\s/.test(lines[i]!); i++) items.push(lines[i]!.replace(/^\s*([-*]|\d+\.)\s+/, ""));
      blocks.push(
        <ul key={k} className="grid list-disc gap-1 pl-5">
          {items.map((it, ii) => (
            <li key={ii}>{inline(it)}</li>
          ))}
        </ul>,
      );
    } else {
      const para: string[] = [];
      for (; i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|```|\s*\||\s*([-*]|\d+\.)\s)/.test(lines[i]!); i++) para.push(lines[i]!.trim());
      blocks.push(<p key={k}>{inline(para.join(" "))}</p>);
    }
  }
  return <div className="grid grid-cols-[minmax(0,1fr)] gap-2 text-[13px] leading-relaxed break-words text-foreground/90">{blocks}</div>;
}
