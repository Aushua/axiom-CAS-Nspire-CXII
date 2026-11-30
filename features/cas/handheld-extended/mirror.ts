// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The handheld's own screen: its framebuffer, polled while the view is open,
 * drawn into a canvas. The calculator answers one request at a time, so the
 * poll is gentle (a few a second), pauses while a transfer runs, and stops
 * when nothing is looking at it.
 *
 * Recording is the canvas itself: a MediaRecorder over its stream, so a
 * lesson can be played back and a student can show their working. Nothing is
 * encoded by us and nothing leaves the page.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { toRgba, type Shot } from "../link/screenshot";
import type { HandheldLink } from "../addons/api";

/** How often the screen is asked for, in ms. Slow enough to leave the link room. */
const EVERY = 320;

export type MirrorFrame = { shot: Shot; at: number };

/** Each canvas's screen at its own size (320×240), for saving it as a picture. */
const native = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/**
 * Puts a decoded screen on a canvas. Scaled by a non-whole amount, nearest
 * neighbour makes some pixels a column wider than others and the text looks
 * grainy; so the screen is blown up by the next whole number with no
 * smoothing, and the browser's smooth scaling only takes it the last bit down
 * to its size ("sharp bilinear", as emulators do it). Cheap on any hardware.
 */
export function draw(canvas: HTMLCanvasElement, shot: Shot) {
  const { width, height, data } = toRgba(shot);
  let src = native.get(canvas);
  if (!src) native.set(canvas, (src = document.createElement("canvas")));
  src.width = width;
  src.height = height;
  src.getContext("2d")?.putImageData(new ImageData(data as unknown as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
  const k = Math.max(1, Math.ceil((canvas.clientWidth * (window.devicePixelRatio || 1)) / width));
  if (canvas.width !== width * k) canvas.width = width * k;
  if (canvas.height !== height * k) canvas.height = height * k;
  const g = canvas.getContext("2d");
  if (!g) return;
  g.imageSmoothingEnabled = false;
  g.drawImage(src, 0, 0, canvas.width, canvas.height);
}

/**
 * The live screen while `on` is true. `busy` (a transfer, say) holds the poll
 * back so the two never fight over the link. Returns the latest frame, or null
 * before the first arrives, and why it stopped, if it did.
 */
export function useMirror(link: HandheldLink | null, on: boolean, busy: boolean, every = EVERY) {
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [frame, setFrame] = useState<MirrorFrame | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hz, setHz] = useState(0);

  useEffect(() => {
    if (!on || !link) return;
    let live = true;
    let timer: number | undefined;
    const seen: number[] = [];
    const tick = async () => {
      if (!live) return;
      if (busy) {
        timer = window.setTimeout(tick, every);
        return;
      }
      try {
        const shot = await link.screenshot();
        if (!live) return;
        setFrame({ shot, at: Date.now() });
        setError(null);
        if (canvas.current) draw(canvas.current, shot);
        seen.push(Date.now());
        while (seen.length > 6) seen.shift();
        const span = seen.length > 1 ? seen[seen.length - 1]! - seen[0]! : 0;
        setHz(span > 0 ? ((seen.length - 1) * 1000) / span : 0);
      } catch (e) {
        if (!live) return;
        setError((e as Error).message);
        // The link may come back (it reconnects); try again rather than give up.
      }
      if (live) timer = window.setTimeout(tick, every);
    };
    void tick();
    return () => {
      live = false;
      if (timer) clearTimeout(timer);
    };
  }, [link, on, busy, every]);

  const stop = useCallback(() => setFrame(null), []);
  return { canvas, frame, error, hz, stop };
}

/** The canvas as a PNG file's bytes, at `scale` times its pixels so it prints sharp. */
export function pngOf(canvas: HTMLCanvasElement, scale = 2): Promise<Blob> {
  canvas = native.get(canvas) ?? canvas;
  const out = document.createElement("canvas");
  out.width = canvas.width * scale;
  out.height = canvas.height * scale;
  const g = out.getContext("2d");
  if (!g) throw new Error("No canvas to draw on");
  g.imageSmoothingEnabled = false;
  g.drawImage(canvas, 0, 0, out.width, out.height);
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("No image"))), "image/png"));
}

/** A recording of a canvas: start, stop, and the file it makes. */
export type Recording = {
  start: () => void;
  stop: () => Promise<Blob | null>;
  running: boolean;
  seconds: number;
};

/**
 * Records the canvas through the browser's own recorder. WebM is what every
 * Chromium offers without a plugin; where it can't record, start does nothing
 * and the buttons stay off.
 */
export function useRecording(get: () => HTMLCanvasElement | null) {
  const rec = useRef<MediaRecorder | null>(null);
  const parts = useRef<Blob[]>([]);
  const [running, setRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const started = useRef(0);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => setSeconds(Math.floor((Date.now() - started.current) / 1000)), 500);
    return () => clearInterval(t);
  }, [running]);

  const start = useCallback(() => {
    const el = get();
    if (!el || typeof MediaRecorder === "undefined" || rec.current) return;
    const stream = el.captureStream(4);
    const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return;
    parts.current = [];
    const r = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_500_000 });
    r.ondataavailable = (e) => e.data.size && parts.current.push(e.data);
    r.start(1000);
    rec.current = r;
    started.current = Date.now();
    setSeconds(0);
    setRunning(true);
  }, [get]);

  const stop = useCallback(async () => {
    const r = rec.current;
    if (!r) return null;
    const done = new Promise<Blob | null>((resolve) => {
      r.onstop = () => resolve(parts.current.length ? new Blob(parts.current, { type: "video/webm" }) : null);
    });
    r.stop();
    for (const t of r.stream.getTracks()) t.stop();
    rec.current = null;
    setRunning(false);
    return done;
  }, []);

  useEffect(() => () => void rec.current?.stop(), []);
  return { start, stop, running, seconds };
}

/** Saves a blob as a file. */
export function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** A file name from a title and the time. */
export function stamp(title: string, ext: string) {
  const d = new Date();
  const at = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}`;
  return `${title.replace(/[\\/:*?"<>|]+/g, "").trim() || "Handheld"} ${at}.${ext}`;
}
