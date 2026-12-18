// Ciri khas tiap map: rintangan yang muncul selama level biasa (bukan saat bos).
// Terumbu = dinding karang bergeser, Kapal Karam = puing jatuh, Palung Magma =
// semburan lava dari dasar. Samudra Es (licin) dan Palung Gelap (pandangan
// terbatas) ditangani di main.ts, jadi tidak punya objek di sini.

type Ctx = CanvasRenderingContext2D;

export type Trait = "none" | "reef" | "ice" | "debris" | "lava" | "dark";

export interface Hazard {
  kind: "wall" | "debris" | "lava";
  x: number; // pusat
  y: number; // sisi atas
  w: number;
  h: number;
  vx: number;
  vy: number;
  warn: number; // sisa waktu tanda peringatan (belum berbahaya)
  life: number; // sisa waktu aktif (lava saja)
  rot: number;
  solid: boolean; // menahan peluru pemain
}

export const HAZARD_TRAITS: Trait[] = ["reef", "debris", "lava"];

export function hazardInterval(trait: Trait, level: number): number {
  if (trait === "reef") return Math.max(4.5, 8.5 - level * 0.25);
  if (trait === "debris") return Math.max(1.3, 2.7 - level * 0.09);
  if (trait === "lava") return Math.max(3, 5.4 - level * 0.14);
  return 99;
}

export function spawnHazard(trait: Trait, level: number, W: number, H: number, rand: () => number, px: number): Hazard | null {
  if (trait === "reef") {
    const w = 110 + rand() * 40;
    return {
      kind: "wall",
      x: 50 + rand() * (W - 100),
      y: -28,
      w,
      h: 26,
      vx: (rand() < 0.5 ? -1 : 1) * (28 + rand() * 22),
      vy: 58 + level * 1.5,
      warn: 0,
      life: Infinity,
      rot: 0,
      solid: true,
    };
  }
  if (trait === "debris") {
    return {
      kind: "debris",
      x: 24 + rand() * (W - 48),
      y: -24,
      w: 24,
      h: 24,
      vx: 0,
      vy: 200 + level * 4,
      warn: 0.9,
      life: Infinity,
      rot: rand() * 6,
      solid: true,
    };
  }
  if (trait === "lava") {
    // sering muncul dekat kapal supaya pemain harus bergeser
    const x = rand() < 0.6 ? Math.min(W - 30, Math.max(30, px + (rand() - 0.5) * 90)) : 30 + rand() * (W - 60);
    return { kind: "lava", x, y: H - 250, w: 46, h: 250, vx: 0, vy: 0, warn: 1.1, life: 0.9, rot: 0, solid: false };
  }
  return null;
}

// false = hapus dari daftar
export function stepHazard(h: Hazard, dt: number, W: number, H: number): boolean {
  if (h.warn > 0) {
    h.warn -= dt;
    return true;
  }
  if (h.kind === "lava") {
    h.life -= dt;
    return h.life > 0;
  }
  h.y += h.vy * dt;
  if (h.kind === "wall") {
    h.x += h.vx * dt;
    if (h.x - h.w / 2 < 0) {
      h.x = h.w / 2;
      h.vx = Math.abs(h.vx);
    } else if (h.x + h.w / 2 > W) {
      h.x = W - h.w / 2;
      h.vx = -Math.abs(h.vx);
    }
  } else {
    h.rot += dt * 5;
  }
  return h.y < H + 40;
}

export function hazardActive(h: Hazard): boolean {
  return h.warn <= 0;
}

function bounds(h: Hazard): [number, number, number, number] {
  if (h.kind === "debris") {
    const s = h.w * 0.5;
    return [h.x - s, h.y - s, h.x + s, h.y + s];
  }
  return [h.x - h.w / 2, h.y, h.x + h.w / 2, h.y + h.h];
}

export function hitsCircle(h: Hazard, cx: number, cy: number, r: number): boolean {
  const [l, t, rt, b] = bounds(h);
  const nx = Math.max(l, Math.min(cx, rt));
  const ny = Math.max(t, Math.min(cy, b));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

// ---------- Gambar ----------
function px(c: Ctx, x: number, y: number, w: number, h: number): void {
  c.fillRect(Math.round(x / 2) * 2, Math.round(y / 2) * 2, Math.max(2, Math.round(w / 2) * 2), Math.max(2, Math.round(h / 2) * 2));
}

export function drawHazards(c: Ctx, list: Hazard[], t: number, H: number): void {
  for (const h of list) {
    if (h.kind === "wall") {
      const l = h.x - h.w / 2;
      c.fillStyle = "#7a2440";
      px(c, l, h.y, h.w, h.h);
      c.fillStyle = "#ff6b8b";
      px(c, l, h.y, h.w, 6);
      c.fillStyle = "#ffd23f";
      for (let i = 8; i < h.w - 8; i += 22) px(c, l + i, h.y + 12, 8, 6);
      c.fillStyle = "#4a1228";
      px(c, l, h.y + h.h - 4, h.w, 4);
    } else if (h.kind === "debris") {
      if (h.warn > 0) {
        const a = 0.35 + 0.35 * Math.sin(t * 24);
        c.fillStyle = `rgba(255,154,60,${a})`;
        px(c, h.x - 8, 6, 16, 16);
        c.fillStyle = `rgba(255,154,60,${a * 0.5})`;
        px(c, h.x - 2, 24, 4, 14);
      } else {
        c.save();
        c.translate(h.x, h.y);
        c.rotate(Math.round(h.rot / (Math.PI / 2)) * (Math.PI / 2)); // kelipatan 90 derajat
        c.fillStyle = "#6b4a2b";
        c.fillRect(-12, -6, 24, 12);
        c.fillStyle = "#b08850";
        c.fillRect(-12, -6, 24, 3);
        c.fillStyle = "#3a2614";
        c.fillRect(-6, 1, 4, 4);
        c.fillRect(4, 1, 4, 4);
        c.restore();
      }
    } else {
      const l = h.x - h.w / 2;
      if (h.warn > 0) {
        const a = 0.25 + 0.3 * Math.sin(t * 20);
        c.fillStyle = `rgba(255,107,91,${a})`;
        px(c, l, H - 16, h.w, 16);
        c.fillStyle = `rgba(255,210,63,${a})`;
        px(c, h.x - 4, H - 40, 8, 24);
      } else {
        c.fillStyle = "#ff3b1f";
        px(c, l, h.y, h.w, h.h);
        c.fillStyle = "#ff9a3c";
        px(c, l + 8, h.y, h.w - 16, h.h);
        c.fillStyle = "#fff1a8";
        px(c, l + 16, h.y + 10 + ((t * 120) % 12), h.w - 32, h.h - 10);
      }
    }
  }
}

// Gelap total kecuali lingkaran cahaya di sekitar kapal. Tepinya berundak (pixel), bukan gradasi halus.
const maskCache = new Map<number, HTMLCanvasElement>();
function darkMask(r: number): HTMLCanvasElement {
  let m = maskCache.get(r);
  if (m) return m;
  const cell = 4;
  const n = Math.ceil((r * 2) / cell);
  m = document.createElement("canvas");
  m.width = m.height = n * cell;
  const c = m.getContext("2d");
  if (c) {
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const d = Math.hypot((i + 0.5) * cell - r, (j + 0.5) * cell - r) / r;
        const a = d < 0.45 ? 0 : d < 0.62 ? 0.3 : d < 0.8 ? 0.62 : d < 1 ? 0.84 : 0.93;
        if (a === 0) continue;
        c.fillStyle = `rgba(1,3,18,${a})`;
        c.fillRect(i * cell, j * cell, cell, cell);
      }
    }
  }
  maskCache.set(r, m);
  return m;
}

export function drawDarkness(c: Ctx, W: number, H: number, x: number, y: number, r: number): void {
  const m = darkMask(r);
  const left = Math.round((x - r) / 4) * 4;
  const top = Math.round((y - r) / 4) * 4;
  c.drawImage(m, left, top);
  c.fillStyle = "rgba(1,3,18,0.93)";
  c.fillRect(0, 0, W, Math.max(0, top)); // atas
  c.fillRect(0, top + m.height, W, Math.max(0, H - top - m.height)); // bawah
  c.fillRect(0, top, Math.max(0, left), m.height); // kiri
  c.fillRect(left + m.width, top, Math.max(0, W - left - m.width), m.height); // kanan
}
