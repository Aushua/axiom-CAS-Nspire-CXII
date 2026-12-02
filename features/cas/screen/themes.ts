// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Themes: how the calculator page is arranged and dressed. A theme moves the
 * page's parts about (the bar under, above or over the device, or down the
 * side; the keypad beside the screen or under it) and sets the colours the
 * calculator draws itself from. Nothing about what the page does changes.
 *
 * The student picks one in Settings (settings-panel.tsx), beside the maths face,
 * so the calculator redraws behind the dialog as it's picked; it's kept in this
 * browser, and "studio" is the page as it ships.
 */
import { pref, setPref } from "../state/persist";

export type ThemeId = "studio" | "graphite" | "paper" | "desk" | "dock" | "deck" | "island" | "rail" | "split";

/** The theme's little diagram in Settings: where the bar and the keys sit, in the theme's own colours. */
export type Preview = {
  bar: "under" | "above" | "dock" | "island" | "rail" | "header";
  keys: "beside" | "under";
  page: string;
  key: string;
  accent: string;
};

export type Theme = {
  name: string;
  blurb: string;
  preview: Preview;
  /** The page's column. */
  page?: string;
  /** The device and its screen/keypad (the motion.div that settles it in). */
  work?: string;
  /** A fixed layer behind the page: its colour and its light. */
  backdrop?: string;
  /** The cas* colours the calculator's screen, keys and pads are drawn from. */
  vars?: Record<string, string>;
  header?: string;
  /** The device body. */
  body?: string;
  /** The screen's frame. */
  screen?: string;
  /** The screen's column. */
  screenBox?: string;
  /** The keypad's column. */
  keys?: string;
  /** The div around the bar under the screen. */
  bar?: string;
};

/** A theme's fixed chrome stops at a panel docked on the right (--dock), so the two never overlap. */
const CLEAR_OF_PANEL = "[right:var(--dock)]";

export const THEMES: Record<ThemeId, Theme> = {
  studio: {
    name: "Studio",
    blurb: "The bar under the device, the keypad beside the screen: the page as it ships.",
    preview: { bar: "under", keys: "beside", page: "#101112", key: "#f6f6f4", accent: "#5aaee6" },
  },

  graphite: {
    name: "Graphite",
    blurb: "Studio's layout in graphite: flat keys, a screen lit from behind.",
    preview: { bar: "under", keys: "beside", page: "#0b0c0e", key: "#2b3138", accent: "#8cc4e2" },
    backdrop: "bg-[#0b0c0e] bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,#1b2a35,transparent)]",
    vars: {
      "--color-casBody": "#171a1e",
      "--color-casBodyLow": "#121417",
      "--color-casKeyFn": "#2b3138",
      "--color-casKeyFnText": "#eef3f7",
      "--color-casKeyNum": "#3a444d",
      "--color-casKeyNumText": "#ffffff",
      "--color-casKeyLight": "#3a444d",
      "--color-casKeyLightText": "#ffffff",
      "--color-casKeyLip": "#0b0c0e",
      "--color-casKeyAlt": "#8cc4e2",
      "--color-casPad": "#232a31",
      "--color-casPadRim": "#39434c",
      "--color-casPadText": "#eef3f7",
    },
    body: "rounded-[34px] border-white/15 bg-[#191c20] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9),inset_0_1px_0_0_rgba(255,255,255,0.16),inset_0_-1px_0_0_rgba(0,0,0,0.6)]",
    screen: "rounded-[10px] ring-white/20 shadow-[0_0_70px_-12px_rgba(90,174,230,0.55)]",
    bar: "[&>div]:rounded-full [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/[0.04] [&>div]:px-3 [&>div]:py-2",
  },

  paper: {
    name: "Paper",
    blurb: "Warm and light: a white calculator on cream, keys cream with dark print.",
    preview: { bar: "under", keys: "beside", page: "#efe9dd", key: "#f8f4ea", accent: "#9d622b" },
    backdrop: "bg-[#efe9dd] bg-[radial-gradient(ellipse_80%_60%_at_50%_0%,#faf6ec,transparent)]",
    vars: {
      "--color-bg": "#efe9dd",
      "--color-ink": "#241f19",
      "--color-foreground": "#241f19",
      "--color-muted-foreground": "#6f6455",
      "--color-border": "#d8cdb9",
      "--color-card": "#fffdf8",
      "--color-muted": "#efe8da",
      "--color-focus": "#9d622b",
      "--color-casBody": "#ffffff",
      "--color-casBodyLow": "#f5efe2",
      "--color-casKeyFn": "#f8f4ea",
      "--color-casKeyFnText": "#2a2622",
      "--color-casKeyNum": "#e9e0cd",
      "--color-casKeyNumText": "#241f19",
      "--color-casKeyLight": "#e9e0cd",
      "--color-casKeyLightText": "#241f19",
      "--color-casKeyLip": "#cdc2ab",
      "--color-casKeyAlt": "#8d7f66",
      "--color-casPad": "#fbf7ee",
      "--color-casPadRim": "#ded4c1",
      "--color-casPadText": "#3a342b",
      "--color-casCtrl": "#9d622b",
      "--color-casCtrlText": "#ffffff",
    },
    body: "border-black/10 bg-white shadow-[0_30px_70px_-35px_rgba(70,52,24,0.55)]",
    screen: "rounded-[6px] ring-black/20",
  },

  desk: {
    name: "Desk",
    blurb: "The bar sits above the device, under the name: the tools before the work.",
    preview: { bar: "above", keys: "beside", page: "#101112", key: "#f6f6f4", accent: "#5aaee6" },
    page: "flex flex-col [&>footer]:order-3",
    work: "order-2",
    bar: "order-1 mt-0 mb-3 [&>div]:rounded-2xl [&>div]:border [&>div]:border-white/10 [&>div]:bg-surface [&>div]:px-2 [&>div]:py-1.5",
  },

  dock: {
    name: "Dock",
    blurb: "The bar floats over the bottom of the page; the calculator has the rest to itself.",
    preview: { bar: "dock", keys: "beside", page: "#101114", key: "#f6f6f4", accent: "#5aaee6" },
    header: "[&>span:first-child]:hidden",
    body: "border-transparent bg-transparent p-0 shadow-none lg:gap-6 lg:p-0",
    screen: "rounded-[12px] ring-white/10 shadow-[0_30px_90px_-30px_rgba(90,174,230,0.55)]",
    // Room for the dock under the calculator. The body has no padding of its own, so the page adds none.
    page: "pb-24 [--cas-pad:0px]",
    bar: `fixed inset-x-0 bottom-14 z-50 mx-auto mt-0 w-fit max-w-[calc(100%-1.5rem)] ${CLEAR_OF_PANEL} [&>div]:rounded-full [&>div]:border [&>div]:border-white/10 [&>div]:bg-[#141414]/90 [&>div]:px-2 [&>div]:py-1.5 [&>div]:shadow-2xl [&>div]:backdrop-blur-xl`,
  },

  deck: {
    name: "Deck",
    blurb: "The keypad lies under the screen like a laptop's keyboard, the bar closing the deck.",
    preview: { bar: "under", keys: "under", page: "#101112", key: "#f6f6f4", accent: "#5aaee6" },
    page: "lg:max-w-[calc(var(--cas-h)*4/3+2.5rem)]",
    // The screen keeps its height for the keys under it, then the keys follow it.
    body: "lg:flex-col lg:items-stretch lg:gap-0",
    screenBox: "lg:max-w-none",
    // The keys keep a phone's size rather than spreading across the deck.
    keys: "lg:mx-auto lg:mt-5 lg:w-full lg:max-w-[34rem]",
  },

  island: {
    name: "Island",
    blurb: "The controls float in a pill at the top of the window; the calculator has the page to itself.",
    preview: { bar: "island", keys: "beside", page: "#0c0e11", key: "#2b3844", accent: "#6fd3ff" },
    backdrop: "bg-[#0c0e11] bg-[radial-gradient(ellipse_60%_45%_at_50%_20%,#1c2a35,transparent)]",
    vars: {
      "--color-casBody": "#121619",
      "--color-casBodyLow": "#0c1013",
      "--color-casKeyFn": "#1e262e",
      "--color-casKeyFnText": "#e8f1f7",
      "--color-casKeyNum": "#2b3844",
      "--color-casKeyNumText": "#ffffff",
      "--color-casKeyLight": "#2b3844",
      "--color-casKeyLightText": "#ffffff",
      "--color-casKeyLip": "#070a0d",
      "--color-casKeyAlt": "#6fd3ff",
      "--color-casPad": "#161d24",
      "--color-casPadRim": "#2a353f",
      "--color-casPadText": "#e8f1f7",
      "--color-casCtrl": "#2f8fbf",
      "--color-casCtrlText": "#ffffff",
    },
    // A transparent strip mustn't eat clicks on the calculator under it.
    header: `pointer-events-none fixed inset-x-0 top-3 z-40 mb-0 justify-center px-3 ${CLEAR_OF_PANEL} [&>span:first-child]:hidden [&>div]:pointer-events-auto [&>div]:rounded-full [&>div]:border [&>div]:border-white/10 [&>div]:bg-[#121619]/90 [&>div]:px-2 [&>div]:py-1.5 [&>div]:shadow-[0_10px_40px_-10px_rgba(0,0,0,0.9)] [&>div]:backdrop-blur-xl`,
    // Room for the pill over the top of the page.
    page: "pt-16",
    body: "rounded-[30px] border-white/10 bg-[#121619] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95),inset_0_1px_0_0_rgba(255,255,255,0.08)]",
    screen: "rounded-[10px] ring-white/15 shadow-[0_0_70px_-12px_rgba(111,211,255,0.45)]",
    bar: "[&>div]:rounded-full [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/[0.04] [&>div]:px-3 [&>div]:py-2",
  },

  rail: {
    name: "Rail",
    blurb: "On a wide window the name and controls stand in a rail down the left edge, out of the calculator's way.",
    preview: { bar: "rail", keys: "beside", page: "#12100e", key: "#3b342b", accent: "#e0a86a" },
    backdrop: "bg-[#12100e] bg-[radial-gradient(ellipse_55%_45%_at_50%_50%,#241d16,transparent)]",
    vars: {
      "--color-casBody": "#1a1714",
      "--color-casBodyLow": "#14110f",
      "--color-casKeyFn": "#2b2620",
      "--color-casKeyFnText": "#f3ece1",
      "--color-casKeyNum": "#3b342b",
      "--color-casKeyNumText": "#fdf8ef",
      "--color-casKeyLight": "#3b342b",
      "--color-casKeyLightText": "#fdf8ef",
      "--color-casKeyLip": "#0d0b09",
      "--color-casKeyAlt": "#e0a86a",
      "--color-casPad": "#221e19",
      "--color-casPadRim": "#3a332b",
      "--color-casPadText": "#f3ece1",
      "--color-casCtrl": "#b9762f",
      "--color-casCtrlText": "#ffffff",
    },
    // The rail is the page's first column: the calculator sits beside it rather than under a fixed rail
    // that overlapped the keys and ran off the window. Every control takes the column's width, so a long
    // profile name truncates instead of widening its button past the others.
    header:
      "2xl:col-start-1 2xl:mb-0 2xl:flex-col 2xl:items-stretch 2xl:gap-3 2xl:self-center 2xl:[&>div]:w-full 2xl:[&>div]:flex-col 2xl:[&>div]:items-stretch 2xl:[&>div]:gap-1.5 2xl:[&>div>*]:w-full 2xl:[&>div>div>button]:w-full",
    // The page's width grows by the rail and its gap, so the calculator keeps the size it has elsewhere.
    page: "2xl:grid 2xl:grid-cols-[8.5rem_minmax(0,1fr)] 2xl:items-start 2xl:gap-x-4 2xl:max-w-[calc(var(--cas-kp)+var(--cas-h)*4/3+2.5rem+9.5rem)] 2xl:[&>*:not(header)]:col-start-2",
    body: "rounded-[26px] border-white/10 bg-[#1a1714] shadow-[0_40px_120px_-40px_rgba(0,0,0,0.9),inset_0_1px_0_0_rgba(255,255,255,0.07)]",
    screen: "rounded-[8px] ring-white/15 shadow-[0_0_60px_-14px_rgba(224,168,106,0.4)]",
    bar: "[&>div]:rounded-full [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/[0.04] [&>div]:px-3 [&>div]:py-2",
  },

  split: {
    name: "Split",
    blurb: "A web app's chrome: one bar across the top of the window, the calculator in the page below it.",
    preview: { bar: "header", keys: "beside", page: "#101214", key: "#3a4046", accent: "#8fd1a8" },
    backdrop: "bg-[#101214]",
    vars: {
      "--color-casBody": "#1b1d20",
      "--color-casBodyLow": "#16181a",
      "--color-casKeyFn": "#2a2e33",
      "--color-casKeyFnText": "#eef1f3",
      "--color-casKeyNum": "#3a4046",
      "--color-casKeyNumText": "#ffffff",
      "--color-casKeyLight": "#3a4046",
      "--color-casKeyLightText": "#ffffff",
      "--color-casKeyLip": "#0a0b0c",
      "--color-casKeyAlt": "#8fd1a8",
      "--color-casPad": "#1f2226",
      "--color-casPadRim": "#33383e",
      "--color-casPadText": "#eef1f3",
      "--color-casCtrl": "#3f8f5f",
      "--color-casCtrlText": "#ffffff",
    },
    header: `fixed inset-x-0 top-0 z-40 mb-0 border-b border-border bg-bg/85 px-4 py-2.5 backdrop-blur-xl ${CLEAR_OF_PANEL}`,
    page: "pt-16 [--cas-pad:0px]",
    // No device at all: the screen and the keys sit on the page, a workspace rather than an object.
    // With no frame around them, the keys stand on the same line as the screen rather than floating centred.
    body: "border-transparent bg-transparent p-0 shadow-none lg:items-start lg:gap-8 lg:p-0",
    screen: "rounded-[10px] ring-white/20 shadow-[0_24px_70px_-30px_rgba(0,0,0,0.9)]",
    bar: "[&>div]:rounded-full [&>div]:border [&>div]:border-white/10 [&>div]:bg-white/[0.04] [&>div]:px-3 [&>div]:py-2",
  },
};

export const THEME_IDS = Object.keys(THEMES) as ThemeId[];

/** The theme this browser chose, "studio" for one it doesn't know. */
export function loadTheme(): ThemeId {
  const id = pref<string>("theme", "studio");
  return id in THEMES ? (id as ThemeId) : "studio";
}

export function saveTheme(id: ThemeId) {
  setPref("theme", id);
}
