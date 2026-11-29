// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Interaction sounds: cuelume (MIT), synthesised in the browser with Web
 * Audio, so there are no audio files and nothing is fetched. Bubble's soft
 * knocks and drips throughout. Handheld Setup's Sounds turns them off; the page's Settings also sets their volume.
 * Toasts sound from toast.tsx.
 */
import { bind, play, setTheme } from "cuelume";

export { play as cue, setEnabled as setSounds, setVolume, unlock as unlockSounds } from "cuelume";

setTheme("bubble");
// The data-cuelume-* attributes on the buttons around the screen.
bind();

