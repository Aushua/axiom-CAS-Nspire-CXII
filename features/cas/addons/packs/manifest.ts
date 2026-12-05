// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What a pack repo holds, checked before anything from it is kept or run:
 *
 * - `axiom-store.json` in the repo's root, the index: the repo's name and
 *   author and every pack in it with what the store shows, so adding a repo
 *   is one request;
 * - `<path>/pack.json` in each pack's folder: what it adds (commands, key
 *   combinations, settings), its files (main script, docs, screenshots) and
 *   the permissions it asks for, which may not go beyond what the index says.
 *
 * docs/packs.md is the author's guide to both. Pure, so it's tested as is.
 */

/** What a pack's script may reach beyond its own commands, dialogs, settings and storage (sandbox.ts). */
export const PACK_PERMISSIONS = {
  entry: "Reads and changes the entry line, and enters it",
  cas: "Works things out with the calculator's engine, without adding to your history or variables",
  read: "Reads the page you're on and your last answer",
  keys: "Presses calculator keys, as you would",
} as const;

export type PackPermission = keyof typeof PACK_PERMISSIONS;

export type IndexPack = {
  id: string;
  path: string;
  name: string;
  description: string;
  author?: string;
  version: string;
  permissions: PackPermission[];
};

export type StoreIndex = { name: string; author: string; description?: string; packs: IndexPack[] };

export type PackCommand = {
  id: string;
  label: string;
  description?: string;
  menu?: boolean;
  palette?: boolean;
  apps?: string[];
  /** Types this at the cursor; a command without it is run by the pack's script. */
  insert?: string;
};

export type PackSetting =
  | { key: string; label: string; type: "toggle"; default?: boolean; description?: string }
  | { key: string; label: string; type: "select"; options: string[]; default?: string; description?: string }
  | { key: string; label: string; type: "text"; default?: string; description?: string };

export type PackManifest = {
  id: string;
  name: string;
  version: string;
  author?: string;
  description?: string;
  permissions: PackPermission[];
  main?: string;
  commands: PackCommand[];
  keybinds: { keys: string; command: string }[];
  settings: PackSetting[];
  docs: string[];
  screenshots: string[];
};

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

const ID = /^[a-z0-9][a-z0-9-]{0,47}$/;
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown, max = 200): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;
const optStr = (v: unknown, max = 600) => v === undefined || str(v, max);

/** A path inside the repo: relative, no "..", no tricks. */
export const safePath = (p: unknown): p is string =>
  typeof p === "string" && p.length > 0 && p.length <= 200 && !p.startsWith("/") && !p.includes("\\") && p.split("/").every((s) => s !== "" && s !== "." && s !== "..") && /^[\w./ -]+$/.test(p);

function permissions(v: unknown, where: string): Result<PackPermission[]> {
  if (v === undefined) return { ok: true, value: [] };
  if (!Array.isArray(v)) return { ok: false, error: `${where}: permissions is a list` };
  for (const p of v) if (!(p in PACK_PERMISSIONS)) return { ok: false, error: `${where}: no permission called "${String(p)}" (${Object.keys(PACK_PERMISSIONS).join(", ")})` };
  return { ok: true, value: [...new Set(v as PackPermission[])] };
}

export function parseIndex(json: unknown): Result<StoreIndex> {
  if (!isObj(json)) return { ok: false, error: "axiom-store.json isn't a JSON object" };
  if (!str(json.name, 80)) return { ok: false, error: "axiom-store.json needs a name" };
  if (!str(json.author, 80)) return { ok: false, error: "axiom-store.json needs an author" };
  if (!optStr(json.description)) return { ok: false, error: "axiom-store.json: description is words" };
  if (!Array.isArray(json.packs) || json.packs.length > 100) return { ok: false, error: "axiom-store.json needs a list of packs (100 at most)" };
  const packs: IndexPack[] = [];
  for (const [i, p] of json.packs.entries()) {
    const where = `axiom-store.json, pack ${i + 1}`;
    if (!isObj(p)) return { ok: false, error: `${where} isn't an object` };
    if (typeof p.id !== "string" || !ID.test(p.id)) return { ok: false, error: `${where}: id is lower-case letters, digits and dashes` };
    if (packs.some((x) => x.id === p.id)) return { ok: false, error: `${where}: "${p.id}" is listed twice` };
    if (!safePath(p.path)) return { ok: false, error: `${where}: path is a folder in the repo` };
    if (!str(p.name, 60) || !str(p.description, 300) || !str(p.version, 20)) return { ok: false, error: `${where}: needs a name, a description and a version` };
    if (!optStr(p.author, 80)) return { ok: false, error: `${where}: author is words` };
    const perms = permissions(p.permissions, where);
    if (!perms.ok) return perms;
    packs.push({ id: p.id, path: p.path, name: p.name, description: p.description, version: p.version, permissions: perms.value, ...(typeof p.author === "string" ? { author: p.author } : {}) });
  }
  return { ok: true, value: { name: json.name, author: json.author, ...(typeof json.description === "string" ? { description: json.description } : {}), packs } };
}

/** pack.json, checked against its line in the index (`listed`): same id, and no permission the store page didn't show. */
export function parsePack(json: unknown, listed: Pick<IndexPack, "id" | "permissions">): Result<PackManifest> {
  if (!isObj(json)) return { ok: false, error: "pack.json isn't a JSON object" };
  if (json.id !== listed.id) return { ok: false, error: `pack.json's id is "${String(json.id)}", but the index lists "${listed.id}"` };
  if (!str(json.name, 60) || !str(json.version, 20)) return { ok: false, error: "pack.json needs a name and a version" };
  if (!optStr(json.author, 80) || !optStr(json.description)) return { ok: false, error: "pack.json: author and description are words" };
  const perms = permissions(json.permissions, "pack.json");
  if (!perms.ok) return perms;
  const extra = perms.value.filter((p) => !listed.permissions.includes(p));
  if (extra.length) return { ok: false, error: `pack.json asks for ${extra.join(", ")}, which axiom-store.json doesn't list: the store must show every permission` };
  if (json.main !== undefined && !safePath(json.main)) return { ok: false, error: "pack.json: main is a file in the pack's folder" };

  const list = (k: string, max: number): Result<unknown[]> =>
    json[k] === undefined ? { ok: true, value: [] } : Array.isArray(json[k]) && (json[k] as unknown[]).length <= max ? { ok: true, value: json[k] as unknown[] } : { ok: false, error: `pack.json: ${k} is a list (${max} at most)` };

  const cmds = list("commands", 64);
  if (!cmds.ok) return cmds;
  const commands: PackCommand[] = [];
  for (const c of cmds.value) {
    if (!isObj(c) || typeof c.id !== "string" || !ID.test(c.id) || !str(c.label, 60)) return { ok: false, error: "pack.json: each command needs an id (lower-case, dashes) and a label" };
    if (!optStr(c.description) || !optStr(c.insert, 400)) return { ok: false, error: `pack.json: command ${c.id}: description and insert are words` };
    if (c.apps !== undefined && !(Array.isArray(c.apps) && c.apps.every((a) => typeof a === "string"))) return { ok: false, error: `pack.json: command ${c.id}: apps is a list of page kinds` };
    commands.push({
      id: c.id,
      label: c.label,
      ...(typeof c.description === "string" ? { description: c.description } : {}),
      ...(typeof c.insert === "string" ? { insert: c.insert } : {}),
      ...(c.apps ? { apps: c.apps as string[] } : {}),
      menu: c.menu !== false,
      palette: c.palette !== false,
    });
  }

  const keys = list("keybinds", 64);
  if (!keys.ok) return keys;
  const keybinds: PackManifest["keybinds"] = [];
  for (const k of keys.value) {
    if (!isObj(k) || !str(k.keys, 40) || typeof k.command !== "string") return { ok: false, error: "pack.json: each keybind needs keys and a command" };
    keybinds.push({ keys: k.keys, command: k.command });
  }

  const sets = list("settings", 32);
  if (!sets.ok) return sets;
  const settings: PackSetting[] = [];
  for (const s of sets.value) {
    if (!isObj(s) || typeof s.key !== "string" || !/^[\w-]{1,40}$/.test(s.key) || !str(s.label, 80)) return { ok: false, error: "pack.json: each setting needs a key and a label" };
    if (!optStr(s.description)) return { ok: false, error: `pack.json: setting ${s.key}: description is words` };
    const description = typeof s.description === "string" ? { description: s.description } : {};
    if (s.type === "toggle") settings.push({ key: s.key, label: s.label, type: "toggle", ...(typeof s.default === "boolean" ? { default: s.default } : {}), ...description });
    else if (s.type === "select" && Array.isArray(s.options) && s.options.length && s.options.every((o) => str(o, 80)))
      settings.push({ key: s.key, label: s.label, type: "select", options: s.options as string[], ...(typeof s.default === "string" ? { default: s.default } : {}), ...description });
    else if (s.type === "text") settings.push({ key: s.key, label: s.label, type: "text", ...(typeof s.default === "string" ? { default: s.default } : {}), ...description });
    else return { ok: false, error: `pack.json: setting ${s.key}: type is toggle, select (with options) or text` };
  }

  const files = (k: "docs" | "screenshots"): Result<string[]> => {
    const l = list(k, 12);
    if (!l.ok) return l;
    if (!l.value.every(safePath)) return { ok: false, error: `pack.json: ${k} are files in the pack's folder` };
    return { ok: true, value: l.value as string[] };
  };
  const docs = files("docs");
  if (!docs.ok) return docs;
  const screenshots = files("screenshots");
  if (!screenshots.ok) return screenshots;
  if (screenshots.value.some((p) => !/\.(png|jpe?g|webp)$/i.test(p))) return { ok: false, error: "pack.json: screenshots are PNG, JPEG or WebP" };
  if (docs.value.some((p) => !/\.(md|txt)$/i.test(p))) return { ok: false, error: "pack.json: docs are Markdown (.md) or text" };

  return {
    ok: true,
    value: {
      id: json.id as string,
      name: json.name,
      version: json.version,
      ...(typeof json.author === "string" ? { author: json.author } : {}),
      ...(typeof json.description === "string" ? { description: json.description } : {}),
      permissions: perms.value,
      ...(typeof json.main === "string" ? { main: json.main } : {}),
      commands,
      keybinds,
      settings,
      docs: docs.value,
      screenshots: screenshots.value,
    },
  };
}

/** Every file a pack needs besides pack.json, in the order they're fetched. */
export const packFiles = (m: PackManifest): string[] => [...new Set([...(m.main ? [m.main] : []), ...m.docs, ...m.screenshots])];

/** The pack's settings as it starts: each one's default, or the first choice. */
export function defaultSettings(m: PackManifest): Record<string, string | boolean> {
  return Object.fromEntries(m.settings.map((s) => [s.key, s.type === "toggle" ? (s.default ?? false) : s.type === "select" ? (s.default ?? s.options[0]!) : (s.default ?? "")]));
}
