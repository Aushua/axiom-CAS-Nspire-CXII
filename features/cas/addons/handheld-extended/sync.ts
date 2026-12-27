// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * What Sync does with one document once it's chosen: its copy here sent as it
 * is now, or the handheld's brought back in its place. Either stops, saying
 * why, rather than lose changes the other side doesn't have.
 */
import * as files from "../../files/store";
import { droppedMessage, exportTns, leftOut } from "../../tns/export";
import type { HandheldLink } from "../api";
import type { SyncRow } from "./logic";

type Progress = (done: number, total: number) => void;

/** The copy here, sent. A document changed here is written afresh, under Save's rule: not when something would be left out. Resolves with a warning to show, if any. */
export async function sendCopy(link: HandheldLink, row: SyncRow, progress?: Progress): Promise<string | null> {
  const rec = row.local && (await files.getFile(row.local.path));
  if (!rec) throw new Error(`${row.name} isn't in My Documents any more. Check again.`);
  let bytes = rec.edited ? undefined : rec.bytes;
  let warn: string | null = null;
  if (!bytes && rec.doc) {
    const r = exportTns(rec.doc.doc, rec.doc.settings, rec.doc.definitions);
    if (r.dropped || leftOut(r)) throw new Error(`${row.name} on the handheld wasn't changed: ${droppedMessage(r, { rest: false })}`);
    bytes = r.bytes;
    warn = droppedMessage(r);
  }
  if (!bytes) throw new Error(`${row.name} has no file to send. Open and save it first.`);
  await link.write(row.path, bytes, progress);
  if (await files.savedToDisk(rec.path, bytes, rec.modified)) await files.patch(rec.path, { calcPending: false });
  return warn;
}

/** The handheld's copy, in place of the one here, or beside My Documents' others when there's none. open: the documents open here, whose old version a save would put back. */
export async function fetchCopy(link: HandheldLink, row: SyncRow, open: () => string[], progress?: Progress): Promise<void> {
  const local = row.local;
  /** Asked before the transfer, which can be slow, and again after it. */
  const check = async () => {
    if (!local) return;
    if (open().includes(local.path)) throw new Error(`${row.name} is open here. Close it, then bring it back.`);
    const rec = await files.getFile(local.path);
    if (rec && (rec.edited || rec.calcPending || rec.modified !== local.modified)) throw new Error(`${row.name} has changed here since it was compared. Check again.`);
  };
  await check();
  const bytes = await link.read(row.path, progress);
  await check();
  if (local) return files.replaceBytes(local.path, bytes, row.path);
  // Nothing here yet: it goes in My Documents/Handheld, as a document opened from the handheld would.
  const path = files.join(files.join(files.ROOT, "Handheld"), row.path.replace(/^\/+/, ""));
  await files.replaceBytes((await files.getFile(path)) ? files.join(files.parentOf(path), await files.freeName(files.parentOf(path), files.nameOf(path))) : path, bytes, row.path);
}
