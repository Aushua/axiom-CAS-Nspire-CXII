// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Keeping the documents that live on both sides the same. For every document
 * My Documents has a copy of (one opened from the handheld, or brought across
 * here), which side has changed and what would make them agree. A dry run
 * first; then one button moves them.
 *
 * Only documents that came from the handheld are considered, matched by their
 * own path, so nothing here can write over a document that never came from it.
 */
import { useCallback, useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, Check, GitCompareArrows, RefreshCw } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Checkbox } from "@/components/motion/checkbox";
import { cn } from "@/lib/utils";
import { cue } from "../../sound";
import { toast } from "../../toast";
import * as files from "../../files/store";
import type { HandheldLink } from "../api";
import { planSync, size, type SyncRow } from "./logic";
import { MovingBar, useMoving } from "./files-view";

const HOW: Record<SyncRow["action"], { label: string; tone: string; icon: typeof Check }> = {
  send: { label: "Newer here: send it", tone: "text-cyan-300", icon: ArrowUpFromLine },
  fetch: { label: "Newer on the handheld: bring it back", tone: "text-emerald-300", icon: ArrowDownToLine },
  same: { label: "The same on both", tone: "text-muted-foreground", icon: Check },
  both: { label: "Changed on both: choose one by hand", tone: "text-amber-300", icon: GitCompareArrows },
};

/** Every document on the handheld, by path, however deep. */
async function everything(link: HandheldLink, dir = "/", out: { path: string; size: number; date: number }[] = [], depth = 0) {
  if (depth > 6) return out;
  for (const e of await link.list(dir)) {
    const p = `${dir === "/" ? "" : dir}/${e.name}`;
    if (e.dir) await everything(link, p, out, depth + 1);
    else if (/\.tns$/i.test(e.name)) out.push({ path: p, size: e.size, date: e.date });
  }
  return out;
}

export function SyncTab({ link, setBusy }: { link: HandheldLink; setBusy: (b: boolean) => void }) {
  const [rows, setRows] = useState<SyncRow[] | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const { moving, run, stop, start, stopped } = useMoving();

  useEffect(() => setBusy(Boolean(moving)), [moving, setBusy]);

  const scan = useCallback(async () => {
    setRows(null);
    setError(null);
    try {
      const [local, remote] = await Promise.all([files.all(), everything(link)]);
      const here = local.filter((r) => r.type === "file" && r.calc).map((r) => ({ path: r.path, calc: r.calc!, size: r.size, modified: r.modified }));
      const plan = planSync(here, remote);
      setRows(plan);
      setChosen(plan.filter((r) => r.action === "send" || r.action === "fetch").map((r) => r.path));
      if (plan.length && plan.every((r) => r.action === "same")) cue("success", { emphasis: "subtle" });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [link]);

  useEffect(() => {
    void scan();
  }, [scan]);

  const moves = (rows ?? []).filter((r) => r.action === "send" || r.action === "fetch");

  const agree = async () => {
    const todo = moves.filter((r) => chosen.includes(r.path));
    if (!todo.length) return toast("Nothing chosen to move.");
    start();
    let sent = 0;
    let got = 0;
    for (const r of todo) {
      if (stopped()) break;
      try {
        if (r.action === "send" && r.local) {
          const bytes = (await files.getFile(r.local.path))?.bytes;
          if (!bytes) {
            toast.error(`${r.name} has no file to send. Open and save it first.`);
            continue;
          }
          await run(`Sending ${r.name}`, (p) => link.write(r.path, bytes, p));
          await files.patch(r.local.path, { calcPending: false });
          sent++;
        } else if (r.action === "fetch" && r.remote) {
          const bytes = await run(`Bringing ${r.name} back`, (p) => link.read(r.path, p));
          const rec = r.local ? await files.getFile(r.local.path) : undefined;
          if (rec) await files.put({ ...rec, bytes, size: bytes.length, modified: Date.now(), calc: r.path, calcPending: false });
          // Nothing here yet: it goes in My Documents/Handheld, as a document opened from the handheld would.
          else {
            const path = files.join(files.join(files.ROOT, "Handheld"), r.path.replace(/^\/+/, ""));
            await files.put({ path, type: "file", bytes, size: bytes.length, modified: Date.now(), calc: r.path });
          }
          got++;
        }
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    if (sent || got) toast.success(`${sent ? `${sent} sent` : ""}${sent && got ? ", " : ""}${got ? `${got} brought back` : ""}`);
    await scan();
  };

  if (error) {
    return (
      <div className="grid justify-items-start gap-2 p-4 text-sm">
        <p className="text-destructive">{error}</p>
        <Button size="sm" variant="secondary" onClick={() => void scan()}>
          <RefreshCw size={14} aria-hidden /> Try again
        </Button>
      </div>
    );
  }

  if (!rows) {
    return (
      <div className="flex items-center gap-2 p-4 text-sm text-muted-foreground">
        <RefreshCw size={14} className="animate-spin" aria-hidden />
        Comparing both sides…
      </div>
    );
  }

  if (!rows.length) {
    return (
      <div className="grid justify-items-center gap-2 px-6 py-14 text-center">
        <span aria-hidden className="grid size-11 place-items-center rounded-2xl bg-white/[0.05] text-muted-foreground">
          <GitCompareArrows size={20} />
        </span>
        <p className="text-sm font-medium">Nothing lives on both sides yet</p>
        <p className="max-w-[30ch] text-xs leading-relaxed text-muted-foreground">Open a document from the handheld, or copy one to My Documents. From then on, its two copies are compared here.</p>
      </div>
    );
  }

  return (
    <div className="grid gap-3 p-3">
      <div className="flex items-center gap-2">
        <p className="mr-auto text-xs text-muted-foreground">{moves.length ? `${moves.length} to move` : "Both sides agree"}</p>
        <Button size="sm" variant="ghost" onClick={() => void scan()}>
          <RefreshCw size={14} aria-hidden /> Check again
        </Button>
      </div>

      <ul className="max-h-[46vh] overflow-y-auto rounded-xl border border-white/[0.08]">
        {rows.map((r) => {
          const how = HOW[r.action];
          const on = chosen.includes(r.path);
          const movable = r.action === "send" || r.action === "fetch";
          return (
            <li
              key={r.path}
              className={cn("flex items-start gap-2 border-b border-white/[0.05] px-2.5 py-2 last:border-0", movable && "cursor-default hover:bg-white/[0.03]")}
              onClick={() => movable && setChosen((c) => (on ? c.filter((x) => x !== r.path) : [...c, r.path]))}
            >
              <span className="mt-0.5" onClick={(e) => e.stopPropagation()}>
                <Checkbox checked={on} disabled={!movable} onCheckedChange={() => setChosen((c) => (on ? c.filter((x) => x !== r.path) : [...c, r.path]))} aria-label={`Choose ${r.name}`} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">{size(r.local?.size ?? r.remote?.size ?? 0)}</span>
                </div>
                <div className={cn("flex items-center gap-1 text-[11px]", how.tone)}>
                  <how.icon size={11} aria-hidden />
                  {how.label}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <MovingBar moving={moving} onStop={stop} />

      <div className="grid gap-1">
        <Button
          size="sm"
          disabled={!moves.some((r) => chosen.includes(r.path)) || Boolean(moving)}
          onClick={() => void agree()}
          className="justify-self-start"
        >
          Make them agree
        </Button>
        <p className="text-[10px] leading-relaxed text-muted-foreground">
          Only documents that came from the handheld are touched. One open on the calculator can&apos;t be replaced while it&apos;s open there: close it first.
        </p>
      </div>
    </div>
  );
}
