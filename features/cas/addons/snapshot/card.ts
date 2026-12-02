// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Snapshot's card: the screen picture drawn on a padded background with the
 * document's title and page under it, as one PNG for a slide, a chat or a
 * printed handout. Three looks (dark, light, paper); the caption can be left
 * off. Pure drawing, so the panel only has to hand it a picture.
 */
export type CardStyle = "dark" | "light" | "paper";
export type Caption = { title: string; page: string };

const LOOKS: Record<CardStyle, { bg: [string, string]; ink: string; sub: string; edge: string; shadow: string }> = {
  dark: { bg: ["#191c23", "#0a0c10"], ink: "#f2f4f8", sub: "#98a2b3", edge: "rgba(255,255,255,0.10)", shadow: "rgba(0,0,0,0.55)" },
  light: { bg: ["#fcfdff", "#eaeef5"], ink: "#0f1216", sub: "#5b6472", edge: "rgba(16,20,28,0.10)", shadow: "rgba(18,26,40,0.22)" },
  paper: { bg: ["#ffffff", "#ffffff"], ink: "#14110c", sub: "#6b6459", edge: "rgba(20,17,12,0.14)", shadow: "rgba(30,25,18,0.14)" },
};

/** A picture from a data URL, ready to draw. */
function load(b64: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = `data:image/png;base64,${b64}`;
  return img.decode().then(() => img);
}

/** A line of text cut to the room it has, with an ellipsis. */
function fit(g: CanvasRenderingContext2D, text: string, room: number): string {
  if (g.measureText(text).width <= room) return text;
  let cut = text;
  while (cut.length > 1 && g.measureText(`${cut}…`).width > room) cut = cut.slice(0, -1);
  return `${cut.trimEnd()}…`;
}

export async function compose(b64: string, style: CardStyle, caption: Caption | null): Promise<Blob> {
  // The page's own faces, so the caption matches the rest of Axiom.
  await document.fonts.ready;
  const img = await load(b64);
  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const look = LOOKS[style];
  const pad = Math.round(iw * 0.055);
  const capH = caption ? Math.round(iw * 0.115) : 0;
  const radius = Math.max(8, Math.round(iw * 0.012));
  const w = iw + pad * 2;
  const h = ih + pad * 2 + capH;

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext("2d");
  if (!g) throw new Error("This browser can't draw the card.");

  const bg = g.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, look.bg[0]);
  bg.addColorStop(1, look.bg[1]);
  g.fillStyle = bg;
  g.fillRect(0, 0, w, h);

  // The screen: a soft shadow under it, then the picture clipped to the corners.
  g.save();
  g.shadowColor = look.shadow;
  g.shadowBlur = Math.round(iw * 0.04);
  g.shadowOffsetY = Math.round(iw * 0.012);
  g.beginPath();
  g.roundRect(pad, pad, iw, ih, radius);
  g.fillStyle = "#000";
  g.fill();
  g.restore();

  g.save();
  g.beginPath();
  g.roundRect(pad, pad, iw, ih, radius);
  g.clip();
  g.drawImage(img, pad, pad);
  g.restore();

  // A hairline keeps the screen's own dark edge from melting into a dark card.
  g.beginPath();
  g.roundRect(pad, pad, iw, ih, radius);
  g.strokeStyle = look.edge;
  g.lineWidth = Math.max(1, iw * 0.0012);
  g.stroke();

  if (caption) {
    const room = iw - Math.round(iw * 0.3);
    g.textBaseline = "alphabetic";
    g.fillStyle = look.ink;
    g.font = `600 ${Math.round(iw * 0.027)}px "Outfit Variable", Outfit, system-ui, sans-serif`;
    g.fillText(fit(g, caption.title, room), pad, pad + ih + Math.round(capH * 0.6));
    g.fillStyle = look.sub;
    g.font = `500 ${Math.round(iw * 0.022)}px "Outfit Variable", Outfit, system-ui, sans-serif`;
    g.textAlign = "right";
    g.fillText(caption.page, pad + iw, pad + ih + Math.round(capH * 0.6));
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("The card couldn't be saved."))), "image/png"),
  );
}
