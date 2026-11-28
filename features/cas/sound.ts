// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Interaction sounds: cuelume (MIT), synthesised in the browser with Web
 * Audio, so there are no audio files and nothing is fetched. Bubble's soft
 * knocks and drips throughout. Handheld Setup's Sounds turns them off; the page's Settings also sets their volume.
 *
 * Every toast that says something worked or failed sounds the same way, so
 * those are hooked here once rather than at each of their ~30 callers.
 */
import { bind, play, setTheme } from "cuelume";
import { toast } from "sonner";

export { play as cue, setEnabled as setSounds, setVolume, unlock as unlockSounds } from "cuelume";

setTheme("bubble");
// The data-cuelume-* attributes on the buttons around the screen.
bind();

for (const kind of ["success", "error", "warning"] as const) {
  const show = toast[kind];
  toast[kind] = ((message, data) => {
    play(kind);
    return show(message, data);
  }) as typeof show;
}
