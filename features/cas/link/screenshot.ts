// SPDX-License-Identifier: GPL-3.0-or-later
// Ported from libnspire (GPL-3.0-or-later), https://github.com/Vogtinator/libnspire:
// src/services/screenshot.c (rle_decode). The wire format is as hackspire documents
// it (USB Protocol ▸ Screenshot (RLE)).
/**
 * The handheld's screen as pixels, without a browser: the calculator sends a
 * header and then its screen run-length encoded, in 2-pixel units. Pure, so
 * the decoding can be checked against libnspire's, which has run on real
 * calculators. The colour conversion for 16-bit screens (RGB565), which
 * libnspire never confirmed, was checked on a real CX II (OS 5.3).
 */

/** What the handheld sends before its pixels: the header, then the encoded stream. */
export type Shot = { width: number; height: number; bpp: number; data: Uint8Array };

/** Pixels as an image's bytes: RGBA, which is what a canvas takes. */
export type Rgba = { width: number; height: number; data: Uint8ClampedArray };

/**
 * Decode the run-length stream. A signed length byte starts each block: if
 * it's zero or more, the next unit repeats that many times more; if it's
 * negative, (-n + 1) units follow as they are. A unit is always two pixels,
 * so 1 byte on a 4-bit screen, 2 on 8-bit, 4 on 16-bit — as libnspire's
 * rle_decode does it.
 */
export function decodeRle(bpp: number, input: Uint8Array, outLength: number): Uint8Array {
  const unit = (bpp * 2) / 8;
  const out = new Uint8Array(outLength);
  let inAt = 0;
  let outAt = 0;
  while (inAt < input.length - 1 && outAt < outLength) {
    const n = (input[inAt++]! << 24) >> 24; // signed
    if (n < 0) {
      let len = (-n + 1) * unit;
      len = Math.min(len, outLength - outAt, input.length - inAt);
      out.set(input.subarray(inAt, inAt + len), outAt);
      inAt += len;
      outAt += len;
    } else {
      if (input.length - inAt < unit) return out;
      const from = inAt;
      for (let i = 0; i <= n; i++) {
        if (outLength - outAt < unit) break;
        out.set(input.subarray(from, from + unit), outAt);
        outAt += unit;
      }
      inAt += unit;
    }
  }
  return out;
}

/** The screen's pixels as RGBA. 16-bit is RGB565, 8-bit is grey, 4-bit is 16 greys packed two to a byte. */
export function toRgba(shot: Shot): Rgba {
  const { width, height, bpp } = shot;
  const raw = decodeRle(bpp, shot.data, (width * height * bpp) / 8);
  const data = new Uint8ClampedArray(width * height * 4);
  const put = (i: number, r: number, g: number, b: number) => {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  };
  const px = width * height;
  if (bpp === 16) {
    // RGB565, little-endian in the stream.
    for (let i = 0; i < px; i++) {
      const v = raw[i * 2]! | (raw[i * 2 + 1]! << 8);
      const r = (v >> 11) & 0x1f;
      const g = (v >> 5) & 0x3f;
      const b = v & 0x1f;
      put(i * 4, (r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2));
    }
  } else if (bpp === 8) {
    for (let i = 0; i < px; i++) put(i * 4, raw[i]!, raw[i]!, raw[i]!);
  } else {
    // Four bits a pixel, high nibble first; 0 is black, 15 white.
    for (let i = 0; i < px; i++) {
      const byte = raw[i >> 1]!;
      const v = ((i & 1 ? byte : byte >> 4) & 0xf) * 17;
      put(i * 4, v, v, v);
    }
  }
  return { width, height, data };
}
