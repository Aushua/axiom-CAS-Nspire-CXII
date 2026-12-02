// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What this browser keeps for Packs: the installed packs' files in IndexedDB
 * (axiom-packs, so they run offline and stay as installed until the student
 * updates them), each pack's own storage beside them, and in prefs the repos
 * added, which packs are switched off, the student's key combinations and
 * each pack's settings. Removing the add-on with its data deletes all of it
 * (registry.ts lists these names).
 */
import { createStore, del, delMany, entries, get, keys, set } from "idb-keyval";
import { pref, setPref } from "../../state/persist";
import type { IndexPack, PackManifest, StoreIndex } from "./manifest";

/** An installed pack. uid: "owner/repo#id" ("axiom#id" for one that comes with Axiom), so two repos' ids never clash. */
export type Installed = {
  uid: string;
  /** owner/repo(@ref), or "axiom" for a built-in pack. */
  repo: string;
  sha: string;
  /** From a repo Axiom lists as reviewed (official.ts), at the commit reviewed. */
  official: boolean;
  listed: IndexPack;
  manifest: PackManifest;
  files: Record<string, string | Blob>;
  /** When it was installed: packs start (and claim keys) in this order. */
  at: number;
};

export const PACK_PREFS = ["packRepos", "packsOff", "packKeys", "packSettings"] as const;
export const PACK_DB = "axiom-packs";

const db = createStore(PACK_DB, "packs");

export const uidOf = (repo: string, id: string) => `${repo}#${id}`;

export async function installedPacks(): Promise<Installed[]> {
  const all = await entries<string, Installed>(db);
  return all
    .filter(([k]) => k.startsWith("pack:"))
    .map(([, v]) => v)
    .sort((a, b) => a.at - b.at);
}

export const savePack = (p: Installed) => set(`pack:${p.uid}`, p, db);

/** The pack and everything it stored. */
export async function removePack(uid: string) {
  await del(`pack:${uid}`, db);
  const mine = (await keys<string>(db)).filter((k) => k.startsWith(`data:${uid}:`));
  await delMany(mine, db);
  const off = packsOff().filter((x) => x !== uid);
  setPref("packsOff", off);
  const settings = { ...pref<Record<string, unknown>>("packSettings", {}) };
  delete settings[uid];
  setPref("packSettings", settings);
  setPref("packKeys", Object.fromEntries(Object.entries(packKeys()).filter(([k]) => !k.startsWith(`${uid}:`))));
}

// ---- A pack's own storage (axiom.storage): JSON values, capped so one pack can't fill the disk.

export const MAX_VALUE = 64 * 1024;
export const MAX_KEYS = 256;

export const storageGet = (uid: string, key: string) => get<unknown>(`data:${uid}:${key}`, db).then((v) => v ?? null);

export async function storageSet(uid: string, key: string, value: unknown) {
  if (!key || key.length > 100) throw new Error("A storage key is 1 to 100 characters");
  const size = JSON.stringify(value ?? null).length;
  if (size > MAX_VALUE) throw new Error(`That value is too big to keep (${Math.ceil(size / 1024)} KB; 64 KB at most)`);
  const mine = await storageKeys(uid);
  if (!mine.includes(key) && mine.length >= MAX_KEYS) throw new Error(`A pack keeps ${MAX_KEYS} values at most`);
  await set(`data:${uid}:${key}`, value ?? null, db);
}

export const storageDelete = (uid: string, key: string) => del(`data:${uid}:${key}`, db);

export async function storageKeys(uid: string): Promise<string[]> {
  const prefix = `data:${uid}:`;
  return (await keys<string>(db)).filter((k) => k.startsWith(prefix)).map((k) => k.slice(prefix.length));
}

// ---- Prefs

/** The repos the student added (owner/repo(@ref)); official ones aren't listed here. */
export const customRepos = () => pref<string[]>("packRepos", []);
export const setCustomRepos = (ids: string[]) => setPref("packRepos", ids);

export const packsOff = () => pref<string[]>("packsOff", []);
export const setPackOff = (uid: string, off: boolean) => setPref("packsOff", off ? [...new Set([...packsOff(), uid])] : packsOff().filter((x) => x !== uid));

/** The student's own key combinations: "uid:command" → a combination, or null for none at all. They win over the pack's. */
export const packKeys = () => pref<Record<string, string | null>>("packKeys", {});
export function setPackKey(uid: string, command: string, keys: string | null | undefined) {
  const all = { ...packKeys() };
  if (keys === undefined) delete all[`${uid}:${command}`];
  else all[`${uid}:${command}`] = keys;
  setPref("packKeys", all);
}

export const packSettings = (uid: string) => pref<Record<string, Record<string, string | boolean>>>("packSettings", {})[uid] ?? {};
export function setPackSetting(uid: string, key: string, value: string | boolean) {
  const all = pref<Record<string, Record<string, string | boolean>>>("packSettings", {});
  setPref("packSettings", { ...all, [uid]: { ...all[uid], [key]: value } });
}

// ---- Each repo's listing as last fetched, so the store shows it offline and syncs only when asked.

export type Listing = { index: StoreIndex; at: number };

export const savedListing = (repo: string) => get<Listing>(`index:${repo}`, db);
export const saveListing = (repo: string, index: StoreIndex) => set(`index:${repo}`, { index, at: Date.now() } satisfies Listing, db);
export const forgetListing = (repo: string) => del(`index:${repo}`, db);
