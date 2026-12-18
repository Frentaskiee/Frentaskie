// Menggambar kapal dan musuh dari sprite pixel (data di pixeldata.ts).
// Sprite dilukis sekali ke kanvas kecil lalu di-drawImage, jadi ringan di HP lemah.

import { sprite } from "./fx.js";
import type { Sprite } from "./fx.js";
import { ENEMY_PIXELS, SHIP_PIXELS } from "./pixeldata.js";
import type { BakedSprite } from "./pixeldata.js";
import { drawPixelSprite } from "./sprites.js";
import type { Enemy } from "./types.js";

type Ctx = CanvasRenderingContext2D;

export const CELL = 2; // piksel game per sel sprite

function spriteOf(key: string, b: BakedSprite, frame: number, tint: string | null): Sprite {
  return sprite(`px|${key}|${frame}|${tint ?? "n"}`, (b.w + 2) * CELL, (b.h + 2) * CELL, (c) =>
    drawPixelSprite(c, { rows: b.frames[frame], pal: b.pal }, 0, 0, CELL, tint ?? false),
  );
}

// Gambar sprite dengan pusat entitas di (x, y). Posisi dibulatkan ke piksel penuh supaya tetap tajam.
function put(ctx: Ctx, s: Sprite, b: BakedSprite, x: number, y: number, scale: number): void {
  const w = s.w * scale;
  const h = s.h * scale;
  ctx.drawImage(s.cv, Math.round(x + b.dx * CELL * scale - w / 2), Math.round(y + b.dy * CELL * scale - h / 2), w, h);
}

// ---------- Kapal ----------
// scale 1 = ukuran game; 2 = pratinjau besar (tetap kelipatan bulat supaya tajam).
export function drawShipPixel(ctx: Ctx, id: string, x: number, y: number, t: number, level: number, accent: string, scale = 1): void {
  const arts = SHIP_PIXELS[id] ?? SHIP_PIXELS.kolibri;
  const lv = Math.min(Math.max(Math.round(level), 1), arts.length);
  const b = arts[lv - 1];
  const f = ((Math.floor(t * 6) % 2) + 2) % 2; // t bisa negatif
  const s = spriteOf(`${id}${lv}`, b, f, null);
  const tail = y + (b.dy + b.h / 2) * CELL * scale;
  const u = 2 * scale; // ukuran satu "piksel" gelembung / percikan

  // jejak gelembung di belakang kapal, juga berpetak piksel
  ctx.fillStyle = "#cffafe";
  const n = 4 + lv;
  for (let i = 0; i < n; i++) {
    const k = (t * 2.2 + i / n) % 1;
    const bx = x + Math.round((Math.sin(t * 9 + i * 2.1) * 3 * scale) / u) * u;
    const by = tail - 2 * scale + Math.round((k * 26 * scale) / u) * u;
    ctx.globalAlpha = 0.6 * (1 - k);
    ctx.fillRect(Math.round(bx), Math.round(by), k < 0.5 ? u : u / 2 + 1, k < 0.5 ? u : u / 2 + 1);
  }
  ctx.globalAlpha = 1;

  put(ctx, s, b, x, y, scale);

  // senjata level 4: percikan berputar mengelilingi kapal
  if (lv >= 4) {
    ctx.fillStyle = accent;
    for (let i = 0; i < 6; i++) {
      const a = t * 2 + (i * Math.PI * 2) / 6;
      const px = x + Math.round((Math.cos(a) * 34 * scale) / u) * u;
      const py = y + Math.round((Math.sin(a) * 30 * scale - 2) / u) * u;
      ctx.globalAlpha = 0.5 + 0.4 * Math.sin(t * 6 + i);
      ctx.fillRect(Math.round(px), Math.round(py), u, u);
    }
    ctx.globalAlpha = 1;
  }
}

// ---------- Musuh biasa ----------
export function drawEnemyPixel(ctx: Ctx, e: Enemy, t: number): void {
  const b = ENEMY_PIXELS[e.kind] ?? ENEMY_PIXELS[0];
  // ranjau: lampu merah berkedip; yang lain: dua bingkai bergantian
  const frame = e.kind === 6 ? (Math.sin(t * 6 + e.phase) > 0 ? 0 : 1) : ((Math.floor(t * 6 + e.phase) % 2) + 2) % 2;

  let tint: string | null = null;
  if (e.flash > 0) tint = "#ffffff";
  else if ((e.kind === 3 || e.kind === 5) && e.fireCd > 0 && e.fireCd < 0.6 && Math.sin(t * 30) > 0) tint = "#fecaca"; // jelang menembak
  else if (e.kind === 4 && e.mode === 1 && Math.sin(t * 34) > 0) tint = "#f87171"; // barakuda mengunci

  // barakuda menyambar: jejak pixel di belakangnya
  if (e.kind === 4 && e.mode === 2) {
    ctx.fillStyle = "#93c5fd";
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.4 - i * 0.1;
      ctx.fillRect(Math.round(e.x - 2), Math.round(e.y - e.r - i * 8), 4, 4);
    }
    ctx.globalAlpha = 1;
  }
  put(ctx, spriteOf(`en${e.kind}`, b, frame, tint), b, e.x, e.y, 1);
}
