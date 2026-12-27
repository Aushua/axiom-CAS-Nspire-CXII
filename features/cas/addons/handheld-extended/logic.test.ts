// SPDX-License-Identifier: GPL-3.0-or-later
/** Handheld Extended's own logic, without a cable: sizes, sync plans, duplicates and the backup zip. */
import { describe, expect, it } from "vitest";
import {
  backupZip,
  batteryNote,
  biggest,
  crumbs,
  duplicates,
  eta,
  foldersOf,
  folderUse,
  hashBytes,
  hwName,
  osNote,
  planSync,
  readBackup,
  size,
  speed,
  warnRoom,
} from "./logic";

describe("sizes and speeds", () => {
  it("reads sizes the way a person does", () => {
    expect([size(0), size(999), size(2048), size(5 * 1024 ** 2), size(2 * 1024 ** 3)]).toEqual(["0 B", "999 B", "2 KB", "5.0 MB", "2.00 GB"]);
  });

  it("works out a rate and what's left", () => {
    expect(speed(1000, 500)).toBe(2000);
    expect(speed(1000, 0)).toBe(0);
    expect(eta(1000, 4000, 500)).toBe("2s left");
    expect(eta(1000, 130_000, 500)).toBe("1m 5s left");
    expect(eta(4000, 4000, 500)).toBe("");
  });

  it("breaks a path into the folders to click back through", () => {
    expect(crumbs("/a/b/c")).toEqual([
      { name: "a", path: "/a" },
      { name: "b", path: "/a/b" },
      { name: "c", path: "/a/b/c" },
    ]);
    expect(crumbs("/")).toEqual([]);
  });
});

describe("what to send and what to bring back", () => {
  const local = (calc: string, size: number, modified: number, changed = false) => ({ path: `My Documents/Handheld/${calc.slice(1)}`, calc, size, modified, changed });

  it("sends what's only here, brings back what's only there, and leaves what matches", () => {
    const rows = planSync([local("/a.tns", 10, 1_700_000_000_000), local("/b.tns", 10, 1_700_000_000_000)], [
      { path: "/a.tns", size: 10, date: 1_700_000_000 },
      { path: "/c.tns", size: 4, date: 1_700_000_000 },
    ]);
    expect(rows.map((r) => [r.name, r.action])).toEqual([
      ["a.tns", "same"],
      ["b.tns", "send"],
      ["c.tns", "fetch"],
    ]);
  });

  it("sends the newer side, and says both when the handheld's date can't be trusted", () => {
    const rows = planSync(
      [local("/newer.tns", 10, 1_700_000_500_000, true), local("/older.tns", 10, 1_600_000_000_000), local("/unknown.tns", 11, 1_700_000_000_000)],
      [
        { path: "/newer.tns", size: 10, date: 1_700_000_000 },
        { path: "/older.tns", size: 10, date: 1_700_000_000 },
        // A CX II gives some files a count rather than a date (1 for NspireLogs.zip).
        { path: "/unknown.tns", size: 10, date: 1 },
      ],
    );
    expect(rows.map((r) => [r.name, r.action])).toEqual([
      ["newer.tns", "send"],
      ["older.tns", "fetch"],
      ["unknown.tns", "both"],
    ]);
  });

  it("never replaces a copy with changes of its own, nor sends one without", () => {
    const rows = planSync(
      [local("/newer there.tns", 10, 1_600_000_000_000, true), local("/other size there.tns", 10, 1_700_000_500_000, true), local("/only opened.tns", 10, 1_700_000_500_000), local("/replaced there.tns", 10, 1_700_000_500_000)],
      [
        { path: "/newer there.tns", size: 10, date: 1_700_000_000 },
        { path: "/other size there.tns", size: 12, date: 1_700_000_000 },
        { path: "/only opened.tns", size: 10, date: 1_700_000_000 },
        { path: "/replaced there.tns", size: 12, date: 1_700_000_000 },
      ],
    );
    expect(rows.map((r) => [r.name, r.action])).toEqual([
      ["newer there.tns", "both"],
      ["only opened.tns", "same"],
      ["other size there.tns", "both"],
      ["replaced there.tns", "fetch"],
    ]);
  });

  it("counts a second's difference as the same moment", () => {
    const rows = planSync([local("/a.tns", 10, 1_700_000_000_900)], [{ path: "/a.tns", size: 10, date: 1_700_000_000 }]);
    expect(rows[0]!.action).toBe("same");
  });
});

describe("storage", () => {
  it("finds copies by their bytes", () => {
    const a = hashBytes(Uint8Array.of(1, 2, 3));
    const b = hashBytes(Uint8Array.of(1, 2, 4));
    expect(a).not.toBe(b);
    expect(hashBytes(Uint8Array.of(1, 2, 3))).toBe(a);
    const groups = duplicates([
      { path: "/x.tns", size: 3, hash: a },
      { path: "/y.tns", size: 3, hash: a },
      { path: "/z.tns", size: 3, hash: b },
      { path: "/w.tns", size: 3, hash: b },
      { path: "/v.tns", size: 3, hash: b },
    ]);
    expect(groups.map((g) => g.map((f) => f.path))).toEqual([
      ["/z.tns", "/w.tns", "/v.tns"],
      ["/x.tns", "/y.tns"],
    ]);
  });

  it("adds up each folder's own files and lists the biggest", () => {
    const files = [
      { path: "/a/one.tns", size: 10 },
      { path: "/a/two.tns", size: 5 },
      { path: "/b/three.tns", size: 100 },
    ];
    expect(folderUse(files)).toEqual([
      { path: "/b", bytes: 100, files: 1 },
      { path: "/a", bytes: 15, files: 2 },
    ]);
    expect(biggest(files, 1)).toEqual([{ path: "/b/three.tns", size: 100 }]);
  });
});

describe("backup", () => {
  it("round-trips a whole handheld, folders before what's in them", () => {
    const zip = backupZip([
      { path: "/Examples/Welcome.tns", bytes: Uint8Array.of(1, 2, 3) },
      { path: "/Homework.tns", bytes: Uint8Array.of(9) },
    ]);
    const back = readBackup(zip);
    expect(back.map((f) => f.path)).toEqual(["/Homework.tns", "/Examples/Welcome.tns"]);
    expect([...back[1]!.bytes]).toEqual([1, 2, 3]);
    expect(foldersOf(back.map((f) => f.path))).toEqual(["/Examples"]);
  });
});

describe("the device in words", () => {
  it("names the model", () => {
    expect(hwName(8)).toBe("TI-Nspire CX II CAS");
    expect(hwName(99)).toBe("TI-Nspire (hardware 99)");
  });

  it("only warns about an OS that's too old, and a low battery before a big send", () => {
    expect(osNote("5.3.0.564")).toBeNull();
    expect(osNote("2.1.0.1")).toMatch(/older than 3.0/);
    expect(batteryNote("low", false, 2 * 1024 * 1024)).toMatch(/low/);
    expect(batteryNote("low", true, 2 * 1024 * 1024)).toBeNull();
    expect(batteryNote("low", false, 1024)).toBeNull();
  });

  it("leaves room over what's written", () => {
    expect(warnRoom(200_000, 100_000)).toBeNull();
    expect(warnRoom(100_000, 100_000)).toMatch(/room/);
  });
});
