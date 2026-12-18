// Pengaturan kualitas render + sprite cache.
// Tier 0 = Hemat (HP kentang), 1 = Normal, 2 = Tinggi.
// Kuncinya: tidak ada shadowBlur / gradient per frame untuk objek yang banyak.
// Objek yang banyak (peluru) digambar dari sprite jadi yang dibuat sekali.

export type QualitySetting = "auto" | "high" | "low";
export type Tier = 0 | 1 | 2;

export const fx = {
  tier: 1 as Tier,
  dpr: 1,
  glow: false, // shadowBlur untuk objek tunggal (kapal, bos); hanya Tinggi
  maxParticles: 90,
  burstScale: 1,
  stars: 70,
};

const DEVICE_DPR = Math.max(1, window.devicePixelRatio || 1);

export function setTier(t: Tier): void {
  fx.tier = t;
  fx.dpr = t === 0 ? 1 : t === 1 ? Math.min(DEVICE_DPR, 1.5) : Math.min(DEVICE_DPR, 2);
  fx.glow = t === 2;
  fx.maxParticles = t === 0 ? 40 : t === 1 ? 90 : 200;
  fx.burstScale = t === 0 ? 0.5 : 1;
  fx.stars = t === 0 ? 30 : 70;
}

export function tierFor(q: QualitySetting): Tier {
  return q === "high" ? 2 : q === "low" ? 0 : 1;
}

// ---------- Sprite ----------
export interface Sprite {
  cv: HTMLCanvasElement;
  w: number;
  h: number;
}

const SPRITE_SCALE = 2;
const cache = new Map<string, Sprite>();

// Bikin sprite berukuran w x h (piksel logis), titik (0,0) di tengah.
export function sprite(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): Sprite {
  let s = cache.get(key);
  if (s) return s;
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * SPRITE_SCALE);
  cv.height = Math.ceil(h * SPRITE_SCALE);
  const c = cv.getContext("2d");
  if (c) {
    c.scale(SPRITE_SCALE, SPRITE_SCALE);
    c.translate(w / 2, h / 2);
    paint(c);
  }
  s = { cv, w, h };
  cache.set(key, s);
  return s;
}

// Gambar sprite di (x, y) dengan rotasi rad. Transform dikembalikan seperti semula.
export function blit(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number, rot = 0): void {
  const d = fx.dpr;
  if (rot === 0) {
    // transform dasar sudah scale(dpr), jadi pakai koordinat logis
    ctx.drawImage(s.cv, Math.round(x - s.w / 2), Math.round(y - s.h / 2), s.w, s.h); // bulat = tajam
    return;
  }
  const c = Math.cos(rot) * d;
  const sn = Math.sin(rot) * d;
  ctx.setTransform(c, sn, -sn, c, x * d, y * d);
  ctx.drawImage(s.cv, -s.w / 2, -s.h / 2, s.w, s.h);
  ctx.setTransform(d, 0, 0, d, 0, 0);
}
