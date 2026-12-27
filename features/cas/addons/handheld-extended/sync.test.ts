// SPDX-License-Identifier: GPL-3.0-or-later
/** Sync's moves between My Documents and a simulated CX II (link/fake-calc.ts), over the real link. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS } from "../../engine/evaluate";
import * as files from "../../files/store";
import { FakeCalc } from "../../link/fake-calc";
import { Handheld } from "../../link/handheld";
import { NnseLink } from "../../link/transport";
import { newDocument, type CasDocument } from "../../state/document";
import type { Saved } from "../../state/persist";
import { decodeTns } from "../../tns/decode";
import { exportTns } from "../../tns/export";
import type { HandheldLink } from "../api";
import { localCopy, planSync } from "./logic";
import { fetchCopy, sendCopy } from "./sync";

const idb = vi.hoisted(() => new Map<string, unknown>());
vi.mock("idb-keyval", () => ({
  createStore: () => undefined,
  get: async (k: string) => structuredClone(idb.get(k)),
  set: async (k: string, v: unknown) => void idb.set(k, structuredClone(v)),
  setMany: async (all: [string, unknown][]) => all.forEach(([k, v]) => idb.set(k, structuredClone(v))),
  del: async (k: string) => void idb.delete(k),
  delMany: async (ks: string[]) => ks.forEach((k) => idb.delete(k)),
  entries: async () => [...idb].map(([k, v]) => [k, structuredClone(v)]),
}));

const CALC = "/Homework.tns";
const PATH = "My Documents/Handheld/Homework.tns";
/** The day the simulated handheld dates every file. */
const DATED = 1_700_000_000_000;
const DAY = 86_400_000;

/** A document of one Notes page saying this, as Axiom keeps it. */
const saying = (text: string): Saved => {
  const doc: CasDocument = newDocument("notes", "Homework");
  const page = doc.pages[0]!;
  if (page.kind === "notes") page.paras = [[text]];
  return { doc, settings: DEFAULT_SETTINGS, definitions: [] };
};
const tns = (s: Saved) => exportTns(s.doc, s.settings, s.definitions).bytes;
const WORDS = ["monday", "tuesday", "changes", "theirs"];
/** Which of the tests' words a .tns holds (reading it as a document needs a browser). */
const says = (bytes: Uint8Array) => WORDS.find((w) => [...decodeTns(bytes).xml.values()].join("").includes(w));

let calc: FakeCalc;
let link: HandheldLink;
beforeEach(async () => {
  idb.clear();
  calc = new FakeCalc();
  calc.files.clear();
  link = await Handheld.over(new NnseLink(calc.pipe, () => DATED), true);
});

/** The copy here, as opening the handheld's document left it that long after its date. */
async function opened(text: string, after = 0) {
  const bytes = tns(saying(text));
  calc.files.set(CALC, bytes);
  await files.put({ path: PATH, type: "file", bytes, size: bytes.length, modified: DATED + after, calc: CALC });
  await files.cacheImport(PATH, saying(text));
}
/** Sync's one row, both sides read as they are. */
async function row() {
  const here = (await files.all()).filter((r) => r.calc).map(localCopy);
  const there = (await link.list("/")).filter((e) => !e.dir).map((e) => ({ path: `/${e.name}`, size: e.size, date: e.date }));
  return planSync(here, there)[0]!;
}
const closed = () => [];

describe("bringing the handheld's copy back", () => {
  it("opens as the handheld's, with nothing kept from the old one", async () => {
    await opened("monday", -DAY);
    calc.files.set(CALC, tns(saying("tuesday")));

    await fetchCopy(link, await row(), closed);

    const rec = (await files.getFile(PATH))!;
    expect(says(rec.bytes!)).toBe("tuesday");
    expect([rec.doc, rec.edited ?? false, rec.calc]).toEqual([undefined, false, CALC]);
    expect((await row()).action).toBe("same");
  });

  it("isn't offered over changes made here, whichever side is newer", async () => {
    await opened("monday", -2 * DAY);
    await files.saveDoc(PATH, saying("my own work"));
    idb.set(PATH, { ...(idb.get(PATH) as object), modified: DATED - DAY });
    calc.files.set(CALC, tns(saying("changed on the handheld as well")));

    expect((await row()).action).toBe("both");
  });

  it("stops when the copy here is saved after the two were compared", async () => {
    await opened("monday", -DAY);
    calc.files.set(CALC, tns(saying("tuesday")));
    const compared = await row();
    await files.saveDoc(PATH, saying("my own work"));

    await expect(fetchCopy(link, compared, closed)).rejects.toThrow(/has changed here/);
    expect((await files.getFile(PATH))!.edited).toBe(true);
  });

  it("stops while the document is open here", async () => {
    await opened("monday", -DAY);
    calc.files.set(CALC, tns(saying("tuesday")));

    await expect(fetchCopy(link, await row(), () => [PATH])).rejects.toThrow(/is open here/);
    expect(says((await files.getFile(PATH))!.bytes!)).toBe("monday");
  });

  it("goes beside a document of the student's own with its name", async () => {
    const own = saying("my own, never on the handheld");
    await files.saveDoc(PATH, own);
    calc.files.set(CALC, tns(saying("theirs")));

    await fetchCopy(link, await row(), closed);

    expect((await files.getFile(PATH))!.doc).toEqual(own);
    expect(says((await files.getFile("My Documents/Handheld/Homework 2.tns"))!.bytes!)).toBe("theirs");
  });
});

describe("sending the copy here", () => {
  it("sends the document as it is now, not the file it came from", async () => {
    await opened("monday");
    await files.saveDoc(PATH, saying("changes"));
    await files.patch(PATH, { calcPending: true });
    const r = await row();
    expect(r.action).toBe("send");

    await sendCopy(link, r);

    expect(says(calc.files.get(CALC)!)).toBe("changes");
    const rec = (await files.getFile(PATH))!;
    expect([says(rec.bytes!), rec.edited, rec.calcPending]).toEqual(["changes", false, false]);
  });

  it("still counts as changed when it's saved again during the transfer", async () => {
    await opened("monday");
    await files.saveDoc(PATH, saying("first"));
    const write = link.write.bind(link);
    link.write = async (...a) => {
      await write(...a);
      await new Promise((r) => setTimeout(r, 5));
      await files.saveDoc(PATH, saying("second"));
    };

    await sendCopy(link, await row());

    expect((await files.getFile(PATH))!.edited).toBe(true);
  });

  it("isn't offered for a copy that hasn't changed since it was opened", async () => {
    await opened("monday", DAY);
    expect((await row()).action).toBe("same");
  });
});
