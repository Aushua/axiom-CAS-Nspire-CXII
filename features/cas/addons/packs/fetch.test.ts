// SPDX-License-Identifier: GPL-3.0-or-later
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { downloadPack, fetchIndex, MAX_FILE, parseRepo, repoFromId, repoId, resolveSha } from "./fetch";
import { packFiles, parseIndex, parsePack, safePath } from "./manifest";
import exampleIndex from "../../../../docs/packs-example/axiom-store.json";

const SHA = "a".repeat(40);
const index = {
  name: "VCE Packs",
  author: "Someone",
  packs: [{ id: "forms", path: "packs/forms", name: "Forms", description: "Forms.", version: "1.0.0", permissions: ["entry", "cas"] }],
};
const pack = { id: "forms", name: "Forms", version: "1.0.0", permissions: ["cas"], main: "main.js", docs: ["README.md"], screenshots: ["shots/1.png"] };

/** GitHub, from a map of URL → body (or status). */
function github(files: Record<string, string | number | Uint8Array>) {
  return vi.fn(async (url: string | URL | Request) => {
    const body = files[String(url)];
    if (body === undefined) return new Response("Not Found", { status: 404 });
    if (typeof body === "number") return new Response("", { status: body });
    return new Response(body as BodyInit, { status: 200 });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
}

describe("repo addresses", () => {
  it("reads the ways people paste a GitHub repo", () => {
    expect(parseRepo("https://github.com/o/r")).toEqual({ owner: "o", repo: "r" });
    expect(parseRepo("https://github.com/o/r.git")).toEqual({ owner: "o", repo: "r" });
    expect(parseRepo("github.com/o/r/")).toEqual({ owner: "o", repo: "r" });
    expect(parseRepo("https://github.com/o/my.packs/tree/dev")).toEqual({ owner: "o", repo: "my.packs", ref: "dev" });
    expect(parseRepo("o/r")).toEqual({ owner: "o", repo: "r" });
    expect(parseRepo("https://gitlab.com/o/r")).toBeNull();
    expect(parseRepo("https://github.com/o")).toBeNull();
    expect(repoFromId(repoId({ owner: "o", repo: "r", ref: "dev" }))).toEqual({ owner: "o", repo: "r", ref: "dev" });
  });
});

describe("manifests", () => {
  it("takes a good index and refuses a bad one with a reason", () => {
    expect(parseIndex(index).ok).toBe(true);
    expect(parseIndex({ ...index, packs: [{ ...index.packs[0], id: "Bad Id" }] })).toMatchObject({ ok: false, error: /id is lower-case/ });
    expect(parseIndex({ ...index, packs: [{ ...index.packs[0], path: "../x" }] })).toMatchObject({ ok: false, error: /path/ });
    expect(parseIndex({ ...index, packs: [{ ...index.packs[0], permissions: ["network"] }] })).toMatchObject({ ok: false, error: /no permission called "network"/ });
    expect(parseIndex({ ...index, packs: [index.packs[0], index.packs[0]] })).toMatchObject({ ok: false, error: /twice/ });
  });
  it("refuses a pack.json that asks for more than the store shows", () => {
    expect(parsePack({ ...pack, permissions: ["cas", "keys"] }, { id: "forms", permissions: ["cas"] })).toMatchObject({ ok: false, error: /keys, which axiom-store.json doesn't list/ });
    expect(parsePack({ ...pack, id: "other" }, { id: "forms", permissions: [] })).toMatchObject({ ok: false, error: /index lists "forms"/ });
  });
  it("fills in what pack.json leaves out", () => {
    const p = parsePack({ id: "forms", name: "F", version: "1", commands: [{ id: "go", label: "Go" }] }, { id: "forms", permissions: [] });
    expect(p).toMatchObject({ ok: true, value: { permissions: [], keybinds: [], settings: [], docs: [], commands: [{ id: "go", menu: true, palette: true }] } });
  });
  it("keeps paths inside the pack", () => {
    for (const bad of ["/etc/x", "../x", "a/../b", "a\\b", "", "a//b", "./a"]) expect(safePath(bad), bad).toBe(false);
    expect(safePath("docs/read me.md")).toBe(true);
  });
});

describe("the example repo (docs/packs-example)", () => {
  it("is a valid pack repo as it stands, so it can be published as it is", () => {
    const index = parseIndex(exampleIndex);
    if (!index.ok) throw new Error(index.error);
    for (const listed of index.value.packs) {
      const dir = new URL(`../../../../docs/packs-example/${listed.path}/`, import.meta.url);
      const pack = parsePack(JSON.parse(readFileSync(new URL("pack.json", dir), "utf8")), listed);
      if (!pack.ok) throw new Error(`${listed.id}: ${pack.error}`);
      for (const f of packFiles(pack.value)) expect(existsSync(new URL(f, dir)), `${listed.id}/${f}`).toBe(true);
    }
  });
});

describe("fetching from GitHub", () => {
  const raw = (at: string, path: string) => `https://raw.githubusercontent.com/o/r/${at}/${path}`;

  it("lists a repo's packs in one request", async () => {
    const f = github({ [raw("HEAD", "axiom-store.json")]: JSON.stringify(index) });
    const i = await fetchIndex({ owner: "o", repo: "r" }, undefined, f);
    expect(i.packs.map((p) => p.name)).toEqual(["Forms"]);
    expect(f).toHaveBeenCalledOnce();
  });

  it("says what's wrong in words a student can act on", async () => {
    await expect(fetchIndex({ owner: "o", repo: "r" }, undefined, github({}))).rejects.toThrow(/isn't there \(404\).*public/);
    await expect(fetchIndex({ owner: "o", repo: "r" }, undefined, github({ [raw("HEAD", "axiom-store.json")]: 403 }))).rejects.toThrow(/limiting/);
    await expect(fetchIndex({ owner: "o", repo: "r" }, undefined, github({ [raw("HEAD", "axiom-store.json")]: "{nope" }))).rejects.toThrow(/valid JSON/);
  });

  it("pins the branch to a commit", async () => {
    const f = github({ "https://api.github.com/repos/o/r/commits/HEAD": SHA });
    expect(await resolveSha({ owner: "o", repo: "r" }, f)).toBe(SHA);
    await expect(resolveSha({ owner: "o", repo: "r" }, github({ "https://api.github.com/repos/o/r/commits/HEAD": "<html>" }))).rejects.toThrow(/didn't give a commit/);
  });

  it("fetches pack.json and then each file at that commit, counting as it goes", async () => {
    const f = github({
      [raw(SHA, "packs/forms/pack.json")]: JSON.stringify(pack),
      [raw(SHA, "packs/forms/main.js")]: "axiom.ui.toast('hi')",
      [raw(SHA, "packs/forms/README.md")]: "# Forms",
      [raw(SHA, "packs/forms/shots/1.png")]: new Uint8Array([137, 80, 78, 71]),
    });
    const steps: string[] = [];
    const listed = { id: "forms", path: "packs/forms", name: "Forms", description: "", version: "1", permissions: ["cas" as const] };
    const d = await downloadPack({ owner: "o", repo: "r" }, SHA, listed, (done, total, file) => steps.push(`${done}/${total} ${file}`), f);
    expect(steps).toEqual(["0/1 pack.json", "1/4 pack.json", "2/4 main.js", "3/4 README.md", "4/4 shots/1.png"]);
    expect(d.files["main.js"]).toBe("axiom.ui.toast('hi')");
    expect(d.files["shots/1.png"]).toBeInstanceOf(Blob);
    expect(f.mock.calls.every(([url]) => String(url).includes(SHA))).toBe(true);
  });

  it("refuses a file that's too big", async () => {
    const f = github({
      [raw(SHA, "packs/forms/pack.json")]: JSON.stringify({ ...pack, docs: [], screenshots: [] }),
      [raw(SHA, "packs/forms/main.js")]: "x".repeat(MAX_FILE + 1),
    });
    const listed = { id: "forms", path: "packs/forms", name: "Forms", description: "", version: "1", permissions: ["cas" as const] };
    await expect(downloadPack({ owner: "o", repo: "r" }, SHA, listed, undefined, f)).rejects.toThrow(/too big/);
  });
});
