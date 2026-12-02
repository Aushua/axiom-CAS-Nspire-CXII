// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The running packs, for the store's Packs tab: the add-on (addon.tsx) runs
 * them wherever the student is and publishes what it can do here; the tab
 * (PacksTab), drawn inside the store, reads it. One module, so both halves
 * share it in the add-on's chunk without the shell carrying anything.
 */
import { useSyncExternalStore } from "react";
import type { PackActions } from "./addon";

let current: PackActions | null = null;
const listeners = new Set<() => void>();

export function publish(a: PackActions | null) {
  current = a;
  for (const l of listeners) l();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};

/** The running packs' actions, or null while the add-on is still starting. */
export const useLive = () => useSyncExternalStore(subscribe, () => current);
