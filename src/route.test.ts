// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from "vitest";
import { appHref, isPrivacy, privacyHref } from "./route";

describe("the privacy page's address", () => {
  it("recognises /privacy and nothing else", () => {
    expect(isPrivacy("/privacy")).toBe(true);
    expect(isPrivacy("/privacy/")).toBe(true);
    expect(isPrivacy("/privacy/index.html")).toBe(true);
    expect(isPrivacy("/axiom/privacy")).toBe(true);
    expect(isPrivacy("/")).toBe(false);
    expect(isPrivacy("/myprivacy")).toBe(false);
    expect(isPrivacy("/privacy.html")).toBe(false);
  });

  it("links to it from the app, at the root or under a subpath", () => {
    expect(privacyHref("/")).toBe("/privacy");
    expect(privacyHref("/index.html")).toBe("/privacy");
    expect(privacyHref("/axiom/")).toBe("/axiom/privacy");
    expect(privacyHref("/axiom/index.html")).toBe("/axiom/privacy");
  });

  it("links back to the app from it, whichever form it arrived by", () => {
    expect(appHref("/privacy")).toBe("/");
    expect(appHref("/privacy/")).toBe("/");
    expect(appHref("/privacy/index.html")).toBe("/");
    expect(appHref("/axiom/privacy/")).toBe("/axiom/");
    expect(privacyHref("/privacy")).toBe("/privacy");
  });
});
