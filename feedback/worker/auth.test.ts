// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { adminCookie, isAdmin, passwordMatches } from "./auth";

const value = (setCookie: string) => setCookie.split(";")[0]!;

describe("admin session", () => {
  it("accepts its own cookie until it expires", async () => {
    const c = value(await adminCookie("hunter2", 0));
    expect(await isAdmin(`other=1; ${c}`, "hunter2", 1000)).toBe(true);
    expect(await isAdmin(c, "hunter2", 31 * 86_400_000)).toBe(false);
  });
  it("refuses a cookie signed with another password, a forged one, or no password set", async () => {
    const c = value(await adminCookie("hunter2"));
    expect(await isAdmin(c, "changed")).toBe(false);
    expect(await isAdmin(c.slice(0, -1) + (c.endsWith("0") ? "1" : "0"), "hunter2")).toBe(false);
    expect(await isAdmin(`axiom_admin=99999999999999.${"0".repeat(64)}`, "hunter2")).toBe(false);
    expect(await isAdmin(c, undefined)).toBe(false);
  });
  it("checks the password exactly", async () => {
    expect(await passwordMatches("hunter2", "hunter2")).toBe(true);
    expect(await passwordMatches("hunter", "hunter2")).toBe(false);
  });
});
