// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../engine/evaluate";
import { newDocument } from "./document";
import { restoreOf, type Saved } from "./persist";

const saved = (title: string): Saved => ({ doc: newDocument("calculator", title), settings: DEFAULT_SETTINGS, definitions: [] });

describe("restoreOf", () => {
  it("brings a chat's document back from its file, or as an unsaved snapshot", () => {
    expect(restoreOf({}, undefined)).toBeNull();
    const snap = saved("Work");
    expect(restoreOf({ doc: snap }, undefined)).toEqual({ saved: snap, path: null, dirty: true });
    const file = saved("Work");
    expect(restoreOf({ doc: snap, docPath: "My Documents/Work.tns" }, { ...file, doc: snap.doc })).toEqual({ saved: snap, path: "My Documents/Work.tns", dirty: false });
    const edited = { ...snap, doc: { ...snap.doc, active: 1 } };
    expect(restoreOf({ doc: edited, docPath: "My Documents/Work.tns" }, snap)?.dirty).toBe(true);
    // The file was deleted: the snapshot comes back unsaved.
    expect(restoreOf({ doc: snap, docPath: "My Documents/Gone.tns" }, undefined)?.path).toBeNull();
  });
});
