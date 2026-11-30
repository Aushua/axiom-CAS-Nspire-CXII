// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { encode } from "uqr";
import { qrPath } from "./share-menu";

describe("share QR code", () => {
  it("draws a square per dark module, inside its quiet zone", () => {
    const link = "https://axiom.example/#=abc";
    const qr = qrPath(link)!;
    const dark = encode(link, { ecc: "L", border: 2 }).data.flat().filter(Boolean).length;
    expect(qr.size).toBe(25 + 4);
    expect(qr.d.match(/M/g)).toHaveLength(dark);
    expect(qr.d.startsWith("M2 2")).toBe(true);
  });
  it("offers no QR code for a link too long for one", () => {
    expect(qrPath("x".repeat(2900))).not.toBeNull();
    expect(qrPath("x".repeat(3000))).toBeNull();
  });
});
