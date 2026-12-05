// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (C) 2026 VCE Hub. Part of the /cas calculator: https://github.com/vcehub/cas
/* CAS engine worker: loads Giac (WebAssembly) and evaluates one command per
 * message. Kept out of the bundle so Giac's 19 MB script loads only here.
 *
 * In:  { id, cmd }            evaluate cmd, reply { id, out, ms }
 * Out: { type: "progress", loaded, total }  bytes of Giac downloaded so far
 *      { type: "ready", ms }  once Giac has loaded
 *      { id, error }          if Giac throws
 */
/* global importScripts, Module */
// Relative to this file, so the app works from any folder or subpath.
const GIAC = "giac/1.9.0/giacwasm.js";
// The pinned build's size (scripts/fetch-giac.mjs checks its SHA-256): a
// compressed response's Content-Length counts compressed bytes, so it can't be the total.
const SIZE = 18975188;
const started = Date.now();
let caseval = null;
const queue = [];

self.Module = {
  print: () => {},
  printErr: () => {},
  onRuntimeInitialized() {
    caseval = Module.cwrap("caseval", "string", ["string"]);
    self.postMessage({ type: "ready", ms: Date.now() - started });
    while (queue.length) handle(queue.shift());
  },
};

function handle({ id, cmd }) {
  const t = Date.now();
  try {
    const out = caseval(cmd);
    self.postMessage({ id, out, ms: Date.now() - t });
  } catch (e) {
    self.postMessage({ id, error: String(e) });
  }
}

self.onmessage = (event) => {
  if (caseval) handle(event.data);
  else queue.push(event.data);
};

// Fetched rather than imported straight away, so the page can show the download's progress.
(async () => {
  const res = await fetch(GIAC);
  if (!res.ok || !res.body) throw new Error(`Giac didn't download (${res.status})`);
  const reader = res.body.getReader();
  const chunks = [];
  let loaded = 0;
  let sent = Date.now(); // a download that finishes within 100 ms reports only its end
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    // About ten updates a second: each one re-renders the page.
    if (Date.now() - sent > 100) {
      sent = Date.now();
      self.postMessage({ type: "progress", loaded, total: Math.max(SIZE, loaded) });
    }
  }
  self.postMessage({ type: "progress", loaded, total: loaded });
  const url = URL.createObjectURL(new Blob(chunks, { type: "text/javascript" }));
  importScripts(url);
  URL.revokeObjectURL(url);
})().catch((e) => {
  // Thrown outside the promise so it reaches the page's worker.onerror.
  setTimeout(() => {
    throw e;
  });
});
