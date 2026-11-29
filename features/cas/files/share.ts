// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Share by link: the whole document, compressed, in the link's #fragment
 * (#=…). Browsers never send the fragment to the server, so the document
 * goes from one student's browser to another's without being uploaded
 * anywhere: the link is the file.
 *
 * There's no server to keep the document and hand out a short code for it,
 * so everything goes into making the document itself small: `pack` writes
 * typed maths as text rather than an object per character and drops
 * definitions that later ones replace, and deflate compresses against
 * DICTIONARY, the JSON documents keep repeating, which then costs a few
 * bytes instead of hundreds.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { addDefinition } from "../engine/client";
import type { Saved } from "../state/persist";
import { DICTIONARY } from "./share-dictionary";

/** Also the format's version: a new format takes a new prefix, and the old one is still read. */
const PREFIX = "#=";

/** What marks a string in an array as a string, rather than a run of typed characters. */
const STR = "'";
type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
const isCh = (v: Json): v is { t: "ch"; c: string } =>
  typeof v === "object" && v !== null && !Array.isArray(v) && v.t === "ch" && typeof v.c === "string" && Object.keys(v).length === 2 && Array.from(v.c).length === 1;

/**
 * The document with each run of typed characters ({t:"ch",c:"x"} …) in an
 * array as one string: "solve(" in place of six objects. A string that was
 * already there starts with STR, so `unpack` can tell them apart. A history
 * entry's input and output go altogether when they're just their text typed.
 */
export function pack(v: Json): Json {
  if (Array.isArray(v)) {
    const out: Json[] = [];
    let run = "";
    for (const x of v) {
      // A run can't start with STR, or it would read back as a string: that character stays an object.
      if (isCh(x) && (run || x.c !== STR)) run += x.c;
      else {
        if (run) out.push(run), (run = "");
        out.push(typeof x === "string" ? STR + x : pack(x));
      }
    }
    if (run) out.push(run);
    return out;
  }
  if (v && typeof v === "object") {
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)]));
    for (const k of TYPED) if (typeof v[`${k}Text`] === "string" && JSON.stringify(out[k]) === JSON.stringify(v[`${k}Text`] ? [v[`${k}Text`]] : [])) delete out[k];
    return out;
  }
  return v;
}
/** A history entry's rows, kept beside their text (inputText …): no other saved object has those names. */
const TYPED = ["input", "output"];

export function unpack(v: Json): Json {
  if (Array.isArray(v))
    return v.flatMap((x) => (typeof x !== "string" ? [unpack(x)] : x.startsWith(STR) ? [x.slice(STR.length)] : Array.from(x, (c) => ({ t: "ch", c }))));
  if (v && typeof v === "object") {
    const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unpack(x)]));
    for (const k of TYPED) {
      const text = v[`${k}Text`];
      if (typeof text === "string" && !(k in v)) out[k] = Array.from(text, (c) => ({ t: "ch", c }));
    }
    return out;
  }
  return v;
}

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

/** The fragment for a document: #=<packed JSON deflated against DICTIONARY, base64url>. */
export function shareFragment(saved: Saved): string {
  const lean = { ...saved, definitions: saved.definitions.reduce(addDefinition, []) };
  return PREFIX + toBase64Url(deflateSync(strToU8(JSON.stringify(pack(lean as unknown as Json))), { level: 9, dictionary: DICTIONARY }));
}

/** Whether a URL's hash carries a shared document. */
export const isShareFragment = (hash: string) => hash.startsWith(PREFIX);

/**
 * The document in a share fragment, or null when it isn't one or can't be
 * read (cut short, say).
 */
export function readShareFragment(hash: string): Saved | null {
  if (!isShareFragment(hash)) return null;
  try {
    const bytes = fromBase64Url(decodeURIComponent(hash.slice(PREFIX.length)));
    return checkSaved(unpack(JSON.parse(strFromU8(inflateSync(bytes, { dictionary: DICTIONARY })))));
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
