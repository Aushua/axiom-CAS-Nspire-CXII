// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Packs: third-party extensions from git repos, run sandboxed. It has no
 * panel: while it's switched on (the store's Packs tab, addons-panel.tsx) it
 * runs every installed pack that's on, so their commands, keys and dialogs
 * work wherever the student is, and PacksTab is that tab's view, where packs
 * are found, installed, set up and removed. docs/packs.md is the guide for
 * making one.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader } from "@/components/motion/loader";
import type { AddonProps } from "../addons/api";
import { describeScreen } from "../ai/tools";
import { toast } from "../toast";
import { downloadPack, fetchIndex, repoFromId, resolveSha } from "./fetch";
import type { IndexPack } from "./manifest";
import { officialSha } from "./official";
import { PackRuntime } from "./runtime";
import { Sandbox } from "./sandbox";
import { installedPacks, packsOff, removePack, saveListing, savePack, setPackOff, uidOf, type Installed } from "./store";
import { publish, useLive } from "./live";
import { PacksView } from "./packs-view";

export type Progress = { done: number; total: number; file: string };

/** What the tab can do, all of it here so starting and stopping packs stays in one place. */
export type PackActions = {
  rt: PackRuntime;
  packs: Installed[];
  sync(repo: string): Promise<void>;
  install(repo: string, listed: IndexPack, progress: (p: Progress) => void): Promise<void>;
  remove(uid: string): Promise<void>;
  setOn(uid: string, on: boolean): void;
  restart(uid: string): void;
};

export default function Packs({ host, extend }: AddonProps) {
  const [packs, setPacks] = useState<Installed[]>([]);

  const rt = useMemo(() => {
    let sandbox: Sandbox | null = null;
    const runtime: PackRuntime = new PackRuntime(
      {
        host: host!,
        extend: extend!,
        toast: (text, kind) => (kind === "error" ? toast.error(text) : kind === "success" ? toast.success(text) : toast(text)),
        describe: () => describeScreen(host!().snapshot()),
      },
      () =>
        (sandbox ??= new Sandbox(
          (uid, method, args) => runtime.answer(uid, method, args),
          (uid, why) => runtime.crashed(uid, why),
        )),
    );
    // So the effect below can end the worker with the packs.
    return Object.assign(runtime, { endSandbox: () => (sandbox?.terminate(), (sandbox = null)) });
  }, [host, extend]);

  // Every pack that's on starts with the add-on, in the order installed, and stops with it.
  useEffect(() => {
    let live = true;
    void installedPacks()
      .catch(() => [] as Installed[])
      .then((stored) => {
        if (!live) return;
        setPacks(stored);
        const off = packsOff();
        for (const p of stored) if (!off.includes(p.uid)) void rt.start(p);
      });
    return () => {
      live = false;
      rt.stopAll();
      rt.endSandbox();
    };
  }, [rt]);

  const sync = useCallback(async (repo: string) => {
    const index = await fetchIndex(repoFromId(repo), officialSha(repo));
    await saveListing(repo, index);
  }, []);

  const install = useCallback(
    async (repo: string, listed: IndexPack, progress: (p: Progress) => void) => {
      const r = repoFromId(repo);
      const pinned = officialSha(repo);
      const sha = pinned ?? (await resolveSha(r));
      const { manifest, files } = await downloadPack(r, sha, listed, (done, total, file) => progress({ done, total, file }));
      const uid = uidOf(repo, listed.id);
      const before = packs.find((p) => p.uid === uid);
      const p: Installed = { uid, repo, sha, official: Boolean(pinned), listed, manifest, files, at: before?.at ?? Date.now() };
      await savePack(p);
      setPacks((all) => [...all.filter((x) => x.uid !== uid), p]);
      if (!packsOff().includes(uid)) await rt.start(p);
    },
    [packs, rt],
  );

  const remove = useCallback(
    async (uid: string) => {
      rt.stop(uid);
      await removePack(uid);
      setPacks((all) => all.filter((p) => p.uid !== uid));
    },
    [rt],
  );

  const setOn = useCallback(
    (uid: string, on: boolean) => {
      setPackOff(uid, !on);
      const p = packs.find((x) => x.uid === uid);
      if (on && p) void rt.start(p);
      else rt.stop(uid);
    },
    [packs, rt],
  );

  const restart = useCallback(
    (uid: string) => {
      const p = packs.find((x) => x.uid === uid);
      if (p) void rt.start(p);
    },
    [packs, rt],
  );

  // The store's Packs tab reads these (live.ts); gone when Packs is switched off.
  useEffect(() => publish({ rt, packs, sync, install, remove, setOn, restart }), [rt, packs, sync, install, remove, setOn, restart]);
  useEffect(() => () => publish(null), []);

  return null;
}

/** The store's Packs tab once Packs is on: the running packs' own view. */
export function PacksTab() {
  const actions = useLive();
  if (!actions)
    return (
      <div className="grid justify-items-center gap-2 py-16 text-sm text-muted-foreground">
        <Loader variant="dots" size={22} label="Starting Packs" />
        Starting Packs…
      </div>
    );
  return <PacksView actions={actions} />;
}
