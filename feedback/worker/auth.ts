// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The maintainer's sign-in. There is one account, Axiom, and its password is
 * the Worker's ADMIN_PASSWORD secret. Signing in sets a cookie holding an
 * expiry and its HMAC under that password, so changing the password signs
 * every session out, and there is no session table to keep.
 */

export const COOKIE = "axiom_admin";
const DAYS = 30;

const enc = (s: string) => new TextEncoder().encode(s);
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array(s.match(/../g)!.map((h) => parseInt(h, 16)));
const key = (secret: string) => crypto.subtle.importKey("raw", enc(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);

/** The Set-Cookie header for a fresh session. */
export async function adminCookie(secret: string, now = Date.now()): Promise<string> {
  const exp = String(now + DAYS * 86_400_000);
  const sig = hex(await crypto.subtle.sign("HMAC", await key(secret), enc(`admin:${exp}`)));
  return `${COOKIE}=${exp}.${sig}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${DAYS * 86_400}`;
}

export const clearCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

/** Whether the request carries a session that's unexpired and signed with the current password. */
export async function isAdmin(cookie: string | null, secret: string | undefined, now = Date.now()): Promise<boolean> {
  if (!secret) return false;
  const m = new RegExp(`(?:^|;\\s*)${COOKIE}=(\\d+)\\.([0-9a-f]{64})`).exec(cookie ?? "");
  if (!m || Number(m[1]) < now) return false;
  // verify() compares in constant time.
  return crypto.subtle.verify("HMAC", await key(secret), unhex(m[2]!), enc(`admin:${m[1]}`));
}

/** The password check, in time that doesn't depend on where the guess goes wrong. */
export async function passwordMatches(given: string, secret: string): Promise<boolean> {
  const [a, b] = await Promise.all([given, secret].map(async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", enc(s)))));
  let diff = 0;
  for (let i = 0; i < a!.length; i++) diff |= a![i]! ^ b![i]!;
  return diff === 0;
}
