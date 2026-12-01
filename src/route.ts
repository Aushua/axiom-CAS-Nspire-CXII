// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The site's two addresses. Axiom is one page, and /privacy is the other one,
 * so the app reads the address rather than routing: the host rewrites
 * /privacy to the app (public/_redirects), and main.tsx draws the notice.
 * These keep a link right whether the app is at the root or a subpath, and
 * whichever form of /privacy the visitor arrived by.
 */

/** /privacy, /privacy/, or /privacy/index.html. */
const PRIVACY = /\/privacy(?:\/index\.html)?\/?$/;

export const isPrivacy = (pathname: string): boolean => PRIVACY.test(pathname);

/** The folder the app lives in: "/", or "/axiom/" on GitHub Pages. */
const base = (pathname: string): string => pathname.replace(PRIVACY, "/").replace(/\/index\.html$/, "/").replace(/[^/]*$/, "");

/** The calculator's address, from the privacy page (the same page the app already is). */
export const appHref = (pathname: string): string => base(pathname);

/** The privacy page's address, from either. */
export const privacyHref = (pathname: string): string => `${base(pathname)}privacy`;
