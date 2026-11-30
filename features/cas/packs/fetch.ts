// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Pack repos, read straight from GitHub by the student's browser: no git and
 * no server of ours. Both hosts send CORS headers, so this works under the
 * page's COEP (public/_headers).
 *
 * - The listing is one request: the repo's axiom-store.json at its default
 *   branch (raw.githubusercontent.com/<o>/<r>/HEAD/…).
 * - Installing pins a commit first (api.github.com answers a branch with its
 *   sha), then fetches pack.json and each file it names at that sha, one at
 *   a time for the progress bar. A sha's files never change, so what was
 *   installed (or reviewed, for an official repo) is exactly what runs.
 *
 * shortcut: GitHub only; add another host once its raw files are checked for CORS.
 */
import { packFiles, parseIndex, parsePack, type IndexPack, type PackManifest, type StoreIndex } from "./manifest";

export type Repo = { owner: string; repo: string; ref?: string };

/** One file's limit, and the whole pack's: a pack is a script and some docs, not a download. */
export const MAX_FILE = 512 * 1024;
export const MAX_PACK = 4 * 1024 * 1024;

type Fetch = typeof fetch;

/** "https://github.com/o/r", "github.com/o/r.git", ".../tree/branch" or "o/r" → the repo; null for anything else. */
export function parseRepo(input: string): Repo | null {
  const s = input.trim().replace(/^git\+/, "");
  const m =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/tree\/([\w./-]+?))?\/?$/i.exec(s) ?? /^([\w.-]+)\/([\w.-]+?)(?:\.git)?$/.exec(s);
  if (!m) return null;
  const [, owner, repo, ref] = m;
  if (!owner || !repo || owner.startsWith(".") || repo.startsWith(".")) return null;
  return { owner, repo, ...(ref ? { ref } : {}) };
}

/** How a repo is named in prefs and on screen: owner/repo, and @ref when it isn't the default branch. */
export const repoId = (r: Repo) => `${r.owner}/${r.repo}${r.ref ? `@${r.ref}` : ""}`;
export const repoFromId = (id: string): Repo => {
  const [path = "", ref] = id.split("@");
  const [owner = "", repo = ""] = path.split("/");
  return { owner, repo, ...(ref ? { ref } : {}) };
};
export const repoUrl = (r: Repo) => `https://github.com/${r.owner}/${r.repo}${r.ref ? `/tree/${r.ref}` : ""}`;

const raw = (r: Repo, at: string, path: string) =>
  `https://raw.githubusercontent.com/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.repo)}/${encodeURIComponent(at)}/${path.split("/").map(encodeURIComponent).join("/")}`;

async function get(f: Fetch, url: string, what: string, init?: RequestInit): Promise<Response> {
  let res: Response;
  try {
    res = await f(url, { ...init, credentials: "omit", referrerPolicy: "no-referrer", cache: "no-cache" });
  } catch {
    throw new Error(`Couldn't reach GitHub for ${what}. Check the connection and try again.`);
  }
  if (res.status === 404) throw new Error(`${what} isn't there (404). Check the repo's address and that it's public.`);
  if (res.status === 403 || res.status === 429) throw new Error(`GitHub is limiting requests from this network just now. Try again in a while.`);
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${what}.`);
  return res;
}

/** The body, refused past `max` bytes whatever the headers claim. */
async function body(res: Response, what: string, max = MAX_FILE): Promise<Uint8Array> {
  const said = Number(res.headers.get("content-length") ?? 0);
  if (said > max) throw new Error(`${what} is too big (${Math.ceil(said / 1024)} KB; ${max / 1024} KB at most).`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > max) throw new Error(`${what} is too big (${Math.ceil(bytes.length / 1024)} KB; ${max / 1024} KB at most).`);
  return bytes;
}

async function json(res: Response, what: string): Promise<unknown> {
  try {
    return JSON.parse(new TextDecoder().decode(await body(res, what, 256 * 1024)));
  } catch (e) {
    if (e instanceof SyntaxError) throw new Error(`${what} isn't valid JSON.`);
    throw e;
  }
}

/** The repo's listing, at its branch (or at `at`, a sha, for an official repo pinned to what was reviewed). One request. */
export async function fetchIndex(r: Repo, at?: string, f: Fetch = fetch): Promise<StoreIndex> {
  const res = await get(f, raw(r, at ?? r.ref ?? "HEAD", "axiom-store.json"), `${r.owner}/${r.repo}'s axiom-store.json`);
  const index = parseIndex(await json(res, "axiom-store.json"));
  if (!index.ok) throw new Error(index.error);
  return index.value;
}

/** The commit the repo's branch is at now. */
export async function resolveSha(r: Repo, f: Fetch = fetch): Promise<string> {
  const res = await get(f, `https://api.github.com/repos/${encodeURIComponent(r.owner)}/${encodeURIComponent(r.repo)}/commits/${encodeURIComponent(r.ref ?? "HEAD")}`, `${r.owner}/${r.repo}'s latest commit`, {
    headers: { Accept: "application/vnd.github.sha" },
  });
  const sha = (await res.text()).trim();
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error(`GitHub didn't give a commit for ${r.owner}/${r.repo}.`);
  return sha;
}

export type Downloaded = { manifest: PackManifest; files: Record<string, string | Blob> };

/**
 * pack.json and every file it names, at the commit `sha`, one at a time.
 * progress(done, total, file): total counts pack.json, so it's known after
 * the first file.
 */
export async function downloadPack(r: Repo, sha: string, listed: IndexPack, progress: (done: number, total: number, file: string) => void = () => {}, f: Fetch = fetch): Promise<Downloaded> {
  progress(0, 1, "pack.json");
  const res = await get(f, raw(r, sha, `${listed.path}/pack.json`), `${listed.name}'s pack.json`);
  const parsed = parsePack(await json(res, "pack.json"), listed);
  if (!parsed.ok) throw new Error(parsed.error);
  const manifest = parsed.value;
  const names = packFiles(manifest);
  const total = names.length + 1;
  progress(1, total, "pack.json");
  const files: Record<string, string | Blob> = {};
  let size = 0;
  for (const [i, name] of names.entries()) {
    const bytes = await body(await get(f, raw(r, sha, `${listed.path}/${name}`), `${listed.name}'s ${name}`), name);
    size += bytes.length;
    if (size > MAX_PACK) throw new Error(`${listed.name} is too big (${MAX_PACK / 1024 / 1024} MB at most).`);
    files[name] = /\.(png|jpe?g|webp)$/i.test(name) ? new Blob([bytes as BlobPart], { type: `image/${name.toLowerCase().endsWith("png") ? "png" : name.toLowerCase().endsWith("webp") ? "webp" : "jpeg"}` }) : new TextDecoder().decode(bytes);
    progress(i + 2, total, name);
  }
  return { manifest, files };
}
