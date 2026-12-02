// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Key Coach's deck: one card per menu command, in Leitner boxes. A right
 * answer moves a card up a box and further away in time, a wrong one sends
 * it back to the start. Pure, so it's tested without a browser.
 */
import { menuKey } from "../../menus/types";

export type Card = { box: number; due: number };
/** Cards by command. A command with no card hasn't been seen yet. */
export type Deck = Record<string, Card>;

/** Days until a card in each box comes back; box 0 (missed) comes back after AGAIN instead. */
export const DAYS = [0, 1, 3, 7, 21];
export const TOP_BOX = DAYS.length - 1;
const DAY = 86_400_000;
/** A missed card waits a minute, so other cards come in between rather than the same one straight back. */
export const AGAIN = 60_000;

/** The next command to ask: due cards first (lowest box first), then one not yet seen; null when nothing is due. */
export function next(deck: Deck, commands: string[], now: number): string | null {
  const due = commands.filter((c) => deck[c] && deck[c].due <= now).sort((a, b) => deck[a]!.box - deck[b]!.box || deck[a]!.due - deck[b]!.due);
  return due[0] ?? commands.find((c) => !deck[c]) ?? null;
}

/** When the next of these commands is due, or null if none has a card. */
export function nextDue(deck: Deck, commands: string[]): number | null {
  const dues = commands.flatMap((c) => (deck[c] ? [deck[c].due] : []));
  return dues.length ? Math.min(...dues) : null;
}

export function grade(deck: Deck, command: string, right: boolean, now: number): Deck {
  // A first right answer goes straight to box 1: box 0 is for cards missed.
  const box = right ? Math.min((deck[command]?.box ?? 0) + 1, TOP_BOX) : 0;
  return { ...deck, [command]: { box, due: now + (box ? DAYS[box]! * DAY : AGAIN) } };
}

/** The keys that reach a menu path: [0, 2] → ["menu", "1", "3"]. */
export const pathKeys = (path: number[]): string[] => ["menu", ...path.map(menuKey)];

/** Whether the keys so far are the start of the expected ones (going back a menu is fine: only where you are counts). */
export const onTrack = (expected: string[], got: string[]) => got.every((k, i) => k === expected[i]);
