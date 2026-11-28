// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Share by link: the whole document, compressed, in the link's #fragment
 * (#doc=1.…). Browsers never send the fragment to the server, so the
 * document goes from one student's browser to another's without being
 * uploaded anywhere: the link is the file.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { Saved } from "../state/persist";

const PREFIX = "#doc=";
/** The format's version, so links made now still open after it changes. */
const VERSION = "1";

/** Links longer than this may be cut short by chat apps and email. */
export const LONG_LINK = 8000;

const toBase64Url = (bytes: Uint8Array) => {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};

/** The fragment for a document: #doc=1.<deflated JSON, base64url>. */
export function shareFragment(saved: Saved): string {
  return `${PREFIX}${VERSION}.${toBase64Url(deflateSync(strToU8(JSON.stringify(saved)), { level: 9 }))}`;
}

/** Whether a URL's hash carries a shared document. */
export const isShareFragment = (hash: string) => hash.startsWith(PREFIX);

/**
 * The document in a #doc= fragment, or null when it isn't one or can't be
 * read (cut short, say).
 */
export function readShareFragment(hash: string): Saved | null {
  if (!isShareFragment(hash)) return null;
  const body = hash.slice(PREFIX.length);
  const dot = body.indexOf(".");
  if (dot < 0 || body.slice(0, dot) !== VERSION) return null;
  try {
    return checkSaved(JSON.parse(strFromU8(inflateSync(fromBase64Url(decodeURIComponent(body.slice(dot + 1)))))));
  } catch {
    return null;
  }
}

/**
 * A document from outside (a link, an .axiom file), or null when it isn't one.
 * Only its shape is checked: what's in it is the student's to open, as an
 * uploaded file is.
 */
export function checkSaved(value: unknown): Saved | null {
  const saved = value as Saved | null;
  const doc = saved?.doc;
  if (!doc || !Array.isArray(doc.pages) || !doc.pages.length || typeof doc.active !== "number" || !saved.settings) return null;
  if (doc.active < 0 || doc.active >= doc.pages.length) doc.active = 0;
  if (typeof doc.title !== "string" || !doc.title) doc.title = "Shared";
  return { doc, settings: saved.settings, definitions: Array.isArray(saved.definitions) ? saved.definitions.filter((d) => typeof d === "string") : [] };
}

/**
 * An .axiom file: a document exactly as Axiom keeps it (JSON), so nothing is
 * lost the way it can be in a .tns (Axiom's .tns writing is experimental).
 */
export const AXIOM_EXT = ".axiom";
export const axiomFile = (saved: Saved) => JSON.stringify(saved);
export const readAxiom = (text: string): Saved | null => {
  try {
    return checkSaved(JSON.parse(text));
  } catch {
    return null;
  }
};
/** What an .axiom file is called in My Documents: Quiz.axiom → Quiz.tns, as a document saved here is; Game.py.axiom → Game.py. */
export const axiomName = (name: string) => {
  const stem = name.replace(/\.axiom$/i, "");
  return /\.(tns|py)$/i.test(stem) ? stem : `${stem}.tns`;
};
/** The reverse, for a backup: Quiz.tns → Quiz.axiom, Game.py → Game.py.axiom. */
export const axiomMember = (name: string) => `${name.replace(/\.tns$/i, "")}${AXIOM_EXT}`;
