// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The store's Packs tab, once Packs is on (addons-panel.tsx draws the switch
 * and the warning before it): Installed (each pack switched on or off, its key
 * combinations to change, its settings, docs and console) and Get packs
 * (repos: the reviewed ones Axiom lists and any the student adds by URL,
 * each listed from its one axiom-store.json, with Install and Update and a
 * file-by-file progress bar).
 */
import { useCallback, useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertTriangle, BadgeCheck, ChevronDown, Download, Keyboard, Package, Plus, RefreshCw, RotateCcw, ShieldAlert, Terminal, Trash2 } from "lucide-react";
import { Button } from "@/components/motion/button/base";
import { Input } from "@/components/motion/input";
import { Loader } from "@/components/motion/loader";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/motion/select";
import { Switch } from "@/components/motion/switch";
import { Tabs, TabsList, TabsTrigger } from "@/components/motion/tabs";
import { cn } from "@/shared/lib/utils";
import { PanelNotice } from "../kit/panel";
import { comboOf, normalizeCombo, reservedReason } from "../../extend";
import { cue } from "../../sound";
import { toast } from "../../toast";
import type { PackActions, Progress } from "./addon";
import { DocsView } from "./docs-view";
import { parseRepo, repoId, repoUrl, repoFromId } from "./fetch";
import { defaultSettings, PACK_PERMISSIONS, type IndexPack } from "./manifest";
import { OFFICIAL_REPOS } from "./official";
import { customRepos, forgetListing, packKeys, packsOff, packSettings, savedListing, setCustomRepos, setPackKey, setPackSetting, uidOf, type Installed, type Listing } from "./store";

const MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.userAgent);
const shown = (combo: string) => combo.split("+").map((k) => (k === "Ctrl" && MAC ? "⌘" : k === "Alt" && MAC ? "⌥" : k));

function Keys({ combo }: { combo: string }) {
  return (
    <span className="inline-flex gap-1">
      {shown(combo).map((k, i) => (
        <kbd key={i} className="rounded border border-border bg-muted/60 px-1.5 font-sans text-[12px] leading-5">
          {k}
        </kbd>
      ))}
    </span>
  );
}

function Badge({ official }: { official: boolean }) {
  return official ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[12px] text-emerald-300">
      <BadgeCheck size={12} aria-hidden /> Reviewed
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[12px] text-amber-300">
      <ShieldAlert size={12} aria-hidden /> Not reviewed
    </span>
  );
}

function Permissions({ list }: { list: string[] }) {
  if (!list.length) return <p className="text-xs text-muted-foreground">Asks for nothing beyond its own commands, dialogs and settings.</p>;
  return (
    <ul className="grid gap-1 text-xs">
      {list.map((p) => (
        <li key={p} className="flex gap-2">
          <span className="font-mono text-foreground/80">{p}</span>
          <span className="text-muted-foreground">{PACK_PERMISSIONS[p as keyof typeof PACK_PERMISSIONS] ?? ""}</span>
        </li>
      ))}
    </ul>
  );
}

export function PacksView({ actions }: { actions: PackActions }) {
  const [tab, setTab] = useState<"installed" | "get">("installed");
  return (
    <div className="grid grid-cols-1 gap-4">
      <Tabs value={tab} onValueChange={(v) => (cue("select"), setTab(v as typeof tab))} variant="pill">
        <TabsList>
          <TabsTrigger value="installed" icon={<Package size={14} aria-hidden />}>
            Installed
          </TabsTrigger>
          <TabsTrigger value="get" icon={<Download size={14} aria-hidden />}>
            Get packs
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {tab === "installed" ? <InstalledList actions={actions} /> : <Repos actions={actions} />}
    </div>
  );
}

// ---- Installed

function useRuntime(actions: PackActions) {
  // Any change to a pack's state (running, a log line, a conflict) draws again.
  const [, bump] = useState(0);
  useEffect(() => actions.rt.subscribe(() => bump((n) => n + 1)), [actions.rt]);
}

function InstalledList({ actions }: { actions: PackActions }) {
  useRuntime(actions);
  const [open, setOpen] = useState<string | null>(null);
  const off = packsOff();
  return (
    <div className="grid grid-cols-1 gap-2">
      {actions.packs.length === 0 && <PanelNotice icon={Package} title="No packs yet" body="Add a pack repo under Get packs, then install the packs you want from it." />}
      {actions.packs.map((p) => {
        const on = !off.includes(p.uid);
        const st = actions.rt.state(p.uid);
        const expanded = open === p.uid;
        return (
          <div key={p.uid} className="rounded-xl border border-white/[0.06] bg-muted/30">
            <div className="flex items-center gap-3 px-3 py-2.5">
              <button type="button" className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 hover:opacity-90 active:opacity-80 disabled:opacity-50 disabled:pointer-events-none" aria-expanded={expanded} onClick={() => (cue("tap"), setOpen(expanded ? null : p.uid))}>
                <ChevronDown size={14} aria-hidden className={cn("shrink-0 text-muted-foreground transition-transform", expanded && "rotate-180")} />
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">{p.manifest.name}</span>
                    <span className="text-[12px] text-muted-foreground">{p.manifest.version}</span>
                    <Badge official={p.official} />
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">{p.listed.description}</span>
                </span>
              </button>
              {st?.status === "error" && <AlertTriangle size={16} className="shrink-0 text-red-400" aria-label="Not running" />}
              {st?.status === "starting" && <Loader variant="spinner" size={14} label="Starting" />}
              <Switch ariaLabel={`${p.manifest.name} on`} checked={on} onCheckedChange={(v) => (cue("toggle", { direction: v ? "forward" : "back" }), actions.setOn(p.uid, v))} />
            </div>
            {expanded && <PackDetails p={p} actions={actions} on={on} />}
          </div>
        );
      })}
    </div>
  );
}

function PackDetails({ p, actions, on }: { p: Installed; actions: PackActions; on: boolean }) {
  const st = actions.rt.state(p.uid);
  const [doc, setDoc] = useState(0);
  const docs = p.manifest.docs.map((d) => p.files[d]).filter((d): d is string => typeof d === "string");
  return (
    <div className="grid grid-cols-1 gap-4 border-t border-white/[0.06] px-3 py-3">
      {st?.status === "error" && (
        <div className="flex items-start gap-2 rounded-lg bg-red-500/10 p-2 text-xs text-red-300">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 break-words">{st.error}</span>
          <Button size="sm" variant="ghost" onClick={() => actions.restart(p.uid)}>
            Start again
          </Button>
        </div>
      )}
      {p.manifest.description && <p className="text-[13px] text-foreground/90">{p.manifest.description}</p>}
      <Section title="Permissions">
        <Permissions list={p.manifest.permissions} />
      </Section>
      {on && <CommandKeys p={p} actions={actions} />}
      {p.manifest.settings.length > 0 && <Settings p={p} />}
      {docs.length > 0 && (
        <Section title="Docs">
          {docs.length > 1 && (
            <div className="flex flex-wrap gap-1">
              {p.manifest.docs.map((d, i) => (
                <Button key={d} size="sm" variant={i === doc ? "secondary" : "ghost"} onClick={() => setDoc(i)}>
                  {d.replace(/^.*\//, "").replace(/\.\w+$/, "")}
                </Button>
              ))}
            </div>
          )}
          <DocsView text={docs[doc] ?? ""} />
        </Section>
      )}
      {st && st.log.length > 0 && (
        <details className="group">
          <summary className="flex cursor-pointer items-center gap-2 text-xs font-medium text-muted-foreground">
            <Terminal size={13} aria-hidden /> Console ({st.log.length})
          </summary>
          <pre className="mt-2 max-h-48 overflow-auto rounded-lg bg-black/30 p-2 font-mono text-[12px] leading-relaxed">
            {st.log.map((l, i) => (
              <div key={i} className={l.level === "error" ? "text-red-300" : l.level === "warn" ? "text-amber-300" : ""}>
                {l.text}
              </div>
            ))}
          </pre>
        </details>
      )}
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        {(
          <>
            <span>
              From{" "}
              <a className="underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 hover:opacity-90 active:opacity-80 aria-disabled:opacity-50 aria-disabled:pointer-events-none" href={repoUrl(repoFromId(p.repo))} target="_blank" rel="noreferrer noopener">
                {p.repo}
              </a>{" "}
              at <span className="font-mono">{p.sha.slice(0, 7)}</span>
            </span>
            <Button
              size="sm"
              variant="ghost"
              className="ml-auto text-red-300"
              onClick={() => {
                cue("tap");
                void actions.remove(p.uid).then(() => toast(`${p.manifest.name} is removed, with everything it kept.`));
              }}
            >
              <Trash2 size={14} aria-hidden /> Remove
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid grid-cols-1 gap-1.5">
      <h4 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h4>
      {children}
    </section>
  );
}

/** Each command with the keys that run it: the pack's own, or the student's, which win. */
function CommandKeys({ p, actions }: { p: Installed; actions: PackActions }) {
  const [capturing, setCapturing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const commands = actions.rt.commands(p.uid);
  if (!commands.length) return null;
  const mine = packKeys();
  const conflicts = actions.rt.state(p.uid)?.conflicts ?? [];
  const keysFor = (cmd: string): string[] => {
    const ref = `${p.uid}:${cmd}`;
    if (ref in mine) return mine[ref] ? [normalizeCombo(mine[ref]!) ?? mine[ref]!] : [];
    return actions.rt.ownKeys(p.uid).filter((k) => k.command === cmd).map((k) => normalizeCombo(k.keys) ?? k.keys);
  };
  const choose = (cmd: string, keys: string | null | undefined) => {
    setPackKey(p.uid, cmd, keys);
    actions.rt.publish(p.uid);
    setCapturing(null);
    setError(null);
  };
  const onKey = (cmd: string) => (e: KeyboardEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") return (setCapturing(null), setError(null));
    if (e.key === "Backspace" || e.key === "Delete") return choose(cmd, null);
    const combo = comboOf(e.nativeEvent);
    if (!combo) return;
    const why = reservedReason(combo);
    if (why) return setError(why);
    choose(cmd, combo);
  };
  return (
    <Section title="Commands and keys">
      <ul className="grid gap-1.5">
        {commands.map((c) => {
          const keys = keysFor(c.id);
          const lost = conflicts.filter((x) => x.command === c.id);
          const custom = `${p.uid}:${c.id}` in mine;
          return (
            <li key={c.id} className="grid gap-1">
              <div className="flex items-center gap-2 text-[13px]">
                <span className="min-w-0 flex-1 truncate" title={c.description}>
                  {c.label}
                </span>
                {capturing === c.id ? (
                  <button type="button" autoFocus onKeyDown={onKey(c.id)} onBlur={() => setCapturing(null)} className="rounded-md border border-primary/60 px-2 py-0.5 text-xs text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 hover:opacity-90 active:opacity-80 disabled:opacity-50 disabled:pointer-events-none">
                    Press keys… (Esc cancels, ⌫ none)
                  </button>
                ) : (
                  <>
                    {keys.length ? keys.map((k) => <Keys key={k} combo={k} />) : <span className="text-xs text-muted-foreground">No keys</span>}
                    <Button size="sm" variant="ghost" aria-label={`Change the keys for ${c.label}`} onClick={() => (setError(null), setCapturing(c.id))}>
                      <Keyboard size={14} aria-hidden />
                    </Button>
                    {custom && (
                      <Button size="sm" variant="ghost" aria-label={`Back to ${p.manifest.name}'s own keys for ${c.label}`} onClick={() => choose(c.id, undefined)}>
                        <RotateCcw size={14} aria-hidden />
                      </Button>
                    )}
                  </>
                )}
              </div>
              {lost.map((x) => (
                <p key={x.keys} className="text-xs text-amber-300">
                  {x.keys} isn't bound: {x.reason}.
                </p>
              ))}
              {capturing === c.id && error && <p className="text-xs text-red-300">{error}</p>}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Settings({ p }: { p: Installed }) {
  const [values, setValues] = useState(() => ({ ...defaultSettings(p.manifest), ...packSettings(p.uid) }));
  const set = (key: string, v: string | boolean) => {
    setPackSetting(p.uid, key, v);
    setValues((all) => ({ ...all, [key]: v }));
  };
  return (
    <Section title="Settings">
      <div className="grid gap-3">
        {p.manifest.settings.map((s) => (
          <div key={s.key} className="grid gap-1">
            {s.type === "toggle" ? (
              <Switch label={s.label} checked={Boolean(values[s.key])} onCheckedChange={(v) => (cue("toggle", { direction: v ? "forward" : "back" }), set(s.key, v))} />
            ) : s.type === "select" ? (
              <>
                <span className="text-[13px]">{s.label}</span>
                <Select value={String(values[s.key] ?? "")} onValueChange={(v) => set(s.key, v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {s.options.map((o) => (
                      <SelectItem key={o} value={o}>
                        {o}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </>
            ) : (
              <Input label={s.label} value={String(values[s.key] ?? "")} onChange={(v) => set(s.key, v)} />
            )}
            {s.description && <p className="text-xs text-muted-foreground">{s.description}</p>}
          </div>
        ))}
      </div>
    </Section>
  );
}

// ---- Get packs

type RepoRow = { id: string; official: boolean };

function Repos({ actions }: { actions: PackActions }) {
  const [custom, setCustom] = useState(customRepos);
  const [url, setUrl] = useState("");
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows: RepoRow[] = [...OFFICIAL_REPOS.map((r) => ({ id: r.repo, official: true })), ...custom.map((id) => ({ id, official: false }))];

  const add = async () => {
    const r = parseRepo(url);
    if (!r) return setError("That isn't a GitHub repo's address. It looks like https://github.com/owner/repo.");
    const id = repoId(r);
    if (rows.some((x) => x.id.toLowerCase() === id.toLowerCase())) return setError("That repo is already here.");
    setAdding(true);
    setError(null);
    try {
      await actions.sync(id);
      const next = [...custom, id];
      setCustomRepos(next);
      setCustom(next);
      setUrl("");
      cue("success");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setAdding(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-3">
      <form
        className="grid gap-2 rounded-xl border border-white/[0.06] bg-muted/30 p-3"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <Input label="Add a repo" placeholder="https://github.com/owner/repo" value={url} onChange={(v) => (setUrl(v), setError(null))} error={error ?? undefined} />
        <p className="flex gap-2 text-xs text-muted-foreground">
          <ShieldAlert size={14} className="mt-px shrink-0 text-amber-300" aria-hidden />
          <span>Axiom hasn't checked packs from repos you add. They run sandboxed, with no internet, but read what each asks for before you install it.</span>
        </p>
        <Button type="submit" size="sm" disabled={adding || !url.trim()} className="justify-self-end">
          {adding ? <Loader variant="spinner" size={14} label="Adding" /> : <Plus size={14} aria-hidden />} Add
        </Button>
      </form>
      {rows.length === 0 && <PanelNotice icon={Package} title="No repos yet" body="Add a pack repo's GitHub address above to see its packs." />}
      {rows.map((r) => (
        <RepoCard
          key={r.id}
          row={r}
          actions={actions}
          onRemove={() => {
            const next = custom.filter((x) => x !== r.id);
            setCustomRepos(next);
            setCustom(next);
            void forgetListing(r.id);
          }}
        />
      ))}
    </div>
  );
}

function RepoCard({ row, actions, onRemove }: { row: RepoRow; actions: PackActions; onRemove: () => void }) {
  const [listing, setListing] = useState<Listing | null | undefined>(undefined);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => savedListing(row.id).then((l) => setListing(l ?? null)), [row.id]);
  useEffect(() => void load(), [load]);

  const sync = async () => {
    setSyncing(true);
    setError(null);
    try {
      await actions.sync(row.id);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSyncing(false);
    }
  };

  const index = listing?.index;
  return (
    <div className="grid gap-2 rounded-xl border border-white/[0.06] bg-muted/30 p-3">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium">{index?.name ?? row.id}</span>
            <Badge official={row.official} />
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {index ? `by ${index.author} · ` : ""}
            <a className="underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus/60 hover:opacity-90 active:opacity-80 aria-disabled:opacity-50 aria-disabled:pointer-events-none" href={repoUrl(repoFromId(row.id))} target="_blank" rel="noreferrer noopener">
              {row.id}
            </a>
          </p>
        </div>
        <Button size="sm" variant="ghost" aria-label={`Check ${row.id} for new packs and updates`} disabled={syncing} onClick={() => void sync()}>
          {syncing ? <Loader variant="spinner" size={14} label="Checking" /> : <RefreshCw size={14} aria-hidden />}
        </Button>
        {!row.official && (
          <Button size="sm" variant="ghost" aria-label={`Remove ${row.id} from the list`} onClick={onRemove}>
            <Trash2 size={14} aria-hidden />
          </Button>
        )}
      </div>
      {index?.description && <p className="text-xs text-foreground/80">{index.description}</p>}
      {error && <p className="text-xs text-red-300">{error}</p>}
      {listing === null && !syncing && <p className="text-xs text-muted-foreground">Not checked yet: press ⟳ to list its packs.</p>}
      {listing && <p className="text-[12px] text-muted-foreground">Checked {new Date(listing.at).toLocaleString()}</p>}
      {index?.packs.map((lp) => <ListedPack key={lp.id} repo={row.id} lp={lp} actions={actions} />)}
    </div>
  );
}

function ListedPack({ repo, lp, actions }: { repo: string; lp: IndexPack; actions: PackActions }) {
  const [progress, setProgress] = useState<Progress | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uid = uidOf(repo, lp.id);
  const have = actions.packs.find((p) => p.uid === uid);
  const newer = have && have.manifest.version !== lp.version;
  const more = have ? lp.permissions.filter((x) => !have.manifest.permissions.includes(x)) : [];
  const go = async () => {
    cue("tap");
    setError(null);
    setProgress({ done: 0, total: 1, file: "pack.json" });
    try {
      await actions.install(repo, lp, setProgress);
      cue("success");
      toast.success(`${lp.name} ${have ? "is updated" : "is installed"}.`);
    } catch (e) {
      setError((e as Error).message);
      cue("error");
    } finally {
      setProgress(null);
    }
  };
  return (
    <div className="grid gap-1.5 rounded-lg bg-black/20 p-2.5">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-[13px] font-medium">{lp.name}</span>
            <span className="text-[12px] text-muted-foreground">{lp.version}</span>
          </div>
          <p className="text-xs text-muted-foreground">{lp.description}</p>
        </div>
        {progress ? null : have && !newer ? (
          <span className="text-xs text-muted-foreground">Installed</span>
        ) : (
          <Button size="sm" variant={newer ? "secondary" : "primary"} onClick={() => void go()}>
            {newer ? (more.length ? `Allow ${more.length} more and update` : "Update") : "Install"}
          </Button>
        )}
      </div>
      <Permissions list={lp.permissions} />
      {progress && (
        <div className="grid gap-1" role="status" aria-live="polite">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-emerald-400 transition-[width] duration-200 motion-reduce:transition-none" style={{ width: `${Math.round((progress.done / Math.max(progress.total, 1)) * 100)}%` }} />
          </div>
          <span className="text-[12px] text-muted-foreground">
            {progress.done} of {progress.total} files · {progress.file}
          </span>
        </div>
      )}
      {more.length > 0 && newer && <p className="text-xs text-amber-300">This update also asks for: {more.join(", ")}.</p>}
      {error && <p className="text-xs text-red-300">{error}</p>}
    </div>
  );
}
