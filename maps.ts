// Data map + latar. Tambah map baru cukup dengan menambah satu objek di MAPS.
// Latar dirender SEKALI ke kanvas luar-layar (dasar + lapisan dekorasi),
// lalu tiap frame cuma drawImage: 1 untuk dasar, 2 untuk dekorasi yang bergulir.

import { fx } from "./fx.js";
import type { Trait } from "./hazards.js";

type Ctx = CanvasRenderingContext2D;

export type DecoKind = "coral" | "kelp" | "ice" | "rock" | "plank" | "glow";

export interface MiniBossInfo {
  id: string;
  name: string;
}

export interface MapDef {
  id: string;
  name: string;
  desc: string;
  tag: string; // tingkat kesulitan (Mudah..Mimpi Buruk)
  tagColor: string; // warna lencana kesulitan
  bossId: string;
  bossName: string;
  miniBosses: [MiniBossInfo, MiniBossInfo]; // level 5 & level 10
  unlockHint: string; // teks syarat membuka map
  hud: {
    bg: string; // warna latar HUD & panel
    accent: string; // warna bingkai kanvas & label HUD
  };
  sea: [string, string, string]; // atas, tengah, bawah
  ray: string; // "r,g,b" berkas cahaya
  rayA: number;
  dot: string; // "r,g,b" partikel
  rise?: boolean; // partikel naik (mis. bara)
  scroll: number; // kecepatan gulir dekorasi (px/detik)
  deco: { kind: DecoKind; a: string; b: string; count: number };
  // Pengali kesulitan musuh biasa: HP, kecepatan turun, dan tembakan (laju + kecepatan peluru).
  diff: { hp: number; speed: number; shot: number };
  trait: Trait; // ciri khas map (lihat hazards.ts)
}

export const MAPS: MapDef[] = [
  {
    id: "dalam",
    name: "Laut Dalam",
    desc: "Peta belajar, tanpa rintangan.",
    tag: "Mudah",
    tagColor: "#4be08a",
    bossId: "kraken",
    bossName: "Kraken",
    miniBosses: [
      { id: "ubur_raja", name: "Ubur Raja" },
      { id: "lampu_maut", name: "Lampu Maut" },
    ],
    unlockHint: "",
    hud: { bg: "#0b2f4e", accent: "#1ec2b5" },
    sea: ["#0b5d7a", "#073d5c", "#020f1c"],
    ray: "165,243,252",
    rayA: 0.07,
    dot: "186,230,253",
    scroll: 20,
    deco: { kind: "kelp", a: "#0a4a52", b: "#128a78", count: 12 },
    diff: { hp: 1, speed: 1, shot: 1 },
    trait: "none",
  },
  {
    id: "terumbu",
    name: "Terumbu",
    desc: "Dinding karang bergeser.",
    tag: "Normal",
    tagColor: "#1ec2b5",
    bossId: "guardian_reef",
    bossName: "Guardian Reef",
    miniBosses: [
      { id: "kepiting_karang", name: "Kepiting Karang" },
      { id: "ikan_singa", name: "Ikan Singa" },
    ],
    unlockHint: "Kalahkan Kraken untuk membuka",
    hud: { bg: "#09425a", accent: "#4be08a" },
    sea: ["#14a3b8", "#0b6e92", "#073a5c"],
    ray: "190,255,245",
    rayA: 0.11,
    dot: "220,255,250",
    scroll: 26,
    deco: { kind: "coral", a: "#ff6b8b", b: "#ffd23f", count: 13 },
    diff: { hp: 1.25, speed: 1.1, shot: 1.15 },
    trait: "reef",
  },
  {
    id: "es",
    name: "Samudra Es",
    desc: "Gerak kapal sedikit licin.",
    tag: "Sulit",
    tagColor: "#ffd23f",
    bossId: "leviathan_beku",
    bossName: "Leviathan Beku",
    miniBosses: [
      { id: "narwhal_tombak", name: "Narwhal Tombak" },
      { id: "kristal_hidup", name: "Kristal Hidup" },
    ],
    unlockHint: "Kalahkan Guardian Reef untuk membuka",
    hud: { bg: "#133457", accent: "#7fd4ff" },
    sea: ["#3a7ca5", "#1f4e79", "#0b2545"],
    ray: "220,240,255",
    rayA: 0.09,
    dot: "235,248,255",
    scroll: 24,
    deco: { kind: "ice", a: "#7fb4d6", b: "#dff3ff", count: 10 },
    diff: { hp: 1.5, speed: 1.2, shot: 1.3 },
    trait: "ice",
  },
  {
    id: "bangkai",
    name: "Kapal Karam",
    desc: "Puing jatuh dari atas.",
    tag: "Sangat Sulit",
    tagColor: "#ff9a3c",
    bossId: "kapten_karam",
    bossName: "Kapten Karam",
    miniBosses: [
      { id: "hantu_jangkar", name: "Hantu Jangkar" },
      { id: "gurita_meriam", name: "Gurita Meriam" },
    ],
    unlockHint: "Kalahkan Leviathan Beku untuk membuka",
    hud: { bg: "#15332b", accent: "#f5cf8f" },
    sea: ["#1d4a3a", "#12332c", "#071a17"],
    ray: "190,230,150",
    rayA: 0.06,
    dot: "200,230,190",
    scroll: 18,
    deco: { kind: "plank", a: "#6b4a2b", b: "#b08850", count: 11 },
    diff: { hp: 1.8, speed: 1.3, shot: 1.5 },
    trait: "debris",
  },
  {
    id: "magma",
    name: "Palung Magma",
    desc: "Semburan lava dari dasar.",
    tag: "Ekstrem",
    tagColor: "#ff6b5b",
    bossId: "naga_magma",
    bossName: "Naga Magma",
    miniBosses: [
      { id: "kepiting_lava", name: "Kepiting Lava" },
      { id: "ular_api", name: "Ular Api" },
    ],
    unlockHint: "Kalahkan Kapten Karam untuk membuka",
    hud: { bg: "#320f17", accent: "#ff6b5b" },
    sea: ["#3a0d14", "#240812", "#10030a"],
    ray: "255,140,80",
    rayA: 0.06,
    dot: "255,170,70",
    rise: true,
    scroll: 22,
    deco: { kind: "rock", a: "#2b1216", b: "#ff7a2f", count: 10 },
    diff: { hp: 2.2, speed: 1.4, shot: 1.7 },
    trait: "lava",
  },
  {
    id: "palung",
    name: "Palung Gelap",
    desc: "Pandangan terbatas, gelap.",
    tag: "Mimpi Buruk",
    tagColor: "#b565f2",
    bossId: "pemakan_cahaya",
    bossName: "Pemakan Cahaya",
    miniBosses: [
      { id: "ikan_lentera", name: "Ikan Lentera" },
      { id: "mata_dalam", name: "Mata Dalam" },
    ],
    unlockHint: "Kalahkan Naga Magma untuk membuka",
    hud: { bg: "#0d1236", accent: "#b565f2" },
    sea: ["#0a0f2e", "#060a22", "#010312"],
    ray: "140,120,255",
    rayA: 0.05,
    dot: "120,255,230",
    scroll: 16,
    deco: { kind: "glow", a: "#2a2a6e", b: "#5dffd8", count: 16 },
    diff: { hp: 2.6, speed: 1.5, shot: 2 },
    trait: "dark",
  },
];

export function mapIndex(id: string | null): number {
  const i = MAPS.findIndex((m) => m.id === id);
  return i < 0 ? 0 : i;
}

// ---------- Pelukis (dipakai untuk latar game dan thumbnail) ----------
function rng(seed: string): () => number {
  let s = 0;
  for (const ch of seed) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function paintBase(c: Ctx, w: number, h: number, m: MapDef): void {
  const g = c.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, m.sea[0]);
  g.addColorStop(0.35, m.sea[1]);
  g.addColorStop(1, m.sea[2]);
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);

  // berkas cahaya miring dari permukaan
  const rays: [number, number][] = [
    [40, 70],
    [150, 50],
    [250, 90],
    [330, 40],
  ];
  for (const [x, wd] of rays) {
    const rg = c.createLinearGradient(0, 0, 0, h * 0.8);
    rg.addColorStop(0, `rgba(${m.ray},${m.rayA})`);
    rg.addColorStop(1, `rgba(${m.ray},0)`);
    c.fillStyle = rg;
    c.beginPath();
    c.moveTo(x, 0);
    c.lineTo(x + wd, 0);
    c.lineTo(x + wd - 90, h * 0.8);
    c.lineTo(x - 90, h * 0.8);
    c.closePath();
    c.fill();
  }

  // bayangan gelap di dasar
  const vg = c.createRadialGradient(w / 2, h + 40, 0, w / 2, h + 40, h * 0.6);
  vg.addColorStop(0, "rgba(0,0,0,0.35)");
  vg.addColorStop(1, "rgba(0,0,0,0)");
  c.fillStyle = vg;
  c.fillRect(0, 0, w, h);
}

// Persegi dengan koordinat dibulatkan ke kelipatan 4 supaya tampak "pixel".
function R(c: Ctx, x: number, y: number, w: number, h: number): void {
  c.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, Math.max(4, Math.round(w / 4) * 4), Math.max(4, Math.round(h / 4) * 4));
}

// Satu dekorasi tumbuh ke atas dari titik (x, y).
function item(c: Ctx, kind: DecoKind, x: number, y: number, s: number, a: string, b: string): void {
  switch (kind) {
    case "coral": {
      c.fillStyle = a;
      R(c, x - 4, y - 52 * s, 8, 52 * s);
      R(c, x - 20 * s, y - 34 * s, 16, 8);
      R(c, x - 20 * s, y - 50 * s, 8, 20 * s);
      R(c, x + 8, y - 42 * s, 16 * s, 8);
      R(c, x + 16 * s, y - 62 * s, 8, 24 * s);
      c.fillStyle = b;
      R(c, x - 20 * s, y - 54 * s, 8, 4);
      R(c, x - 4, y - 56 * s, 8, 4);
      R(c, x + 16 * s, y - 66 * s, 8, 4);
      break;
    }
    case "kelp": {
      const segs = Math.round(8 + s * 6);
      for (let i = 0; i < segs; i++) {
        const off = i % 2 ? 4 : -4;
        c.fillStyle = a;
        R(c, x + off, y - (i + 1) * 12, 8, 12);
        c.fillStyle = b;
        R(c, x + off, y - (i + 1) * 12, 4, 12);
      }
      break;
    }
    case "ice": {
      const rows = [44, 36, 28, 20, 12];
      rows.forEach((wd, i) => {
        const ww = wd * s;
        c.fillStyle = a;
        R(c, x - ww / 2, y - (i + 1) * 12 * s, ww, 12 * s);
        c.fillStyle = b;
        R(c, x - ww / 2, y - (i + 1) * 12 * s, 4, 12 * s);
      });
      break;
    }
    case "rock": {
      const rows = [48, 36, 24, 12];
      rows.forEach((wd, i) => {
        const ww = wd * s;
        c.fillStyle = a;
        R(c, x - ww / 2, y - (i + 1) * 12 * s, ww, 12 * s);
      });
      c.fillStyle = b;
      R(c, x - 4, y - 20 * s, 4, 16 * s);
      R(c, x + 4, y - 32 * s, 4, 8);
      break;
    }
    case "plank": {
      c.save();
      c.translate(x, y - 20);
      c.rotate((x % 2 ? 1 : -1) * 0.45);
      c.fillStyle = a;
      c.fillRect(-32 * s, -5, 64 * s, 10);
      c.fillStyle = b;
      c.fillRect(-32 * s, -5, 64 * s, 3);
      c.fillRect(-20 * s, 1, 4, 4);
      c.fillRect(14 * s, 1, 4, 4);
      c.restore();
      break;
    }
    case "glow": {
      c.fillStyle = a;
      R(c, x - 2, y - 56 * s, 4, 56 * s);
      c.fillStyle = b;
      R(c, x - 8, y - 60 * s, 8, 8);
      R(c, x + 4, y - 48 * s, 4, 4);
      R(c, x - 12, y - 36 * s, 4, 4);
      R(c, x + 8, y - 24 * s, 4, 4);
      break;
    }
  }
}

// Lapisan dekorasi: bisa di-tile secara vertikal (item yang terpotong digambar dua kali).
export function paintDeco(c: Ctx, w: number, h: number, m: MapDef): void {
  const r = rng(m.id);
  const d = m.deco;
  for (let i = 0; i < d.count; i++) {
    const edge = r() < 0.72;
    const x = edge ? (r() < 0.5 ? r() * 46 : w - r() * 46) : 60 + r() * (w - 120);
    const y = r() * h;
    const s = 0.7 + r() * 0.8;
    c.globalAlpha = edge ? 0.9 : 0.3;
    item(c, d.kind, x, y, s, d.a, d.b);
    if (y < 200) item(c, d.kind, x, y + h, s, d.a, d.b);
  }
  c.globalAlpha = 1;
}

// ---------- Cache untuk map yang sedang dimainkan ----------
interface Layers {
  key: string;
  base: HTMLCanvasElement;
  deco: HTMLCanvasElement;
}
let layers: Layers | null = null;

function layer(w: number, h: number, scale: number, paint: (c: Ctx) => void): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * scale);
  cv.height = Math.ceil(h * scale);
  const c = cv.getContext("2d");
  if (c) {
    c.scale(scale, scale);
    paint(c);
  }
  return cv;
}

export function drawBackground(ctx: Ctx, w: number, h: number, m: MapDef, scroll: number): void {
  const key = `${m.id}@${fx.dpr}`;
  if (!layers || layers.key !== key) {
    layers = {
      key,
      base: layer(w, h, fx.dpr, (c) => paintBase(c, w, h, m)),
      deco: layer(w, h, fx.dpr, (c) => paintDeco(c, w, h, m)),
    };
  }
  ctx.drawImage(layers.base, 0, 0, w, h);
  const y = scroll % h;
  ctx.drawImage(layers.deco, 0, y - h, w, h);
  ctx.drawImage(layers.deco, 0, y, w, h);
}

// Thumbnail kecil untuk kartu pilih map.
export function paintThumb(cv: HTMLCanvasElement, m: MapDef): void {
  const W = 360;
  const H = 560;
  const c = cv.getContext("2d");
  if (!c) return;
  c.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0);
  paintBase(c, W, H, m);
  paintDeco(c, W, H, m);
}
