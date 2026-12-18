import type {
  Banner,
  Boss,
  Bullet,
  Enemy,
  EnemyBullet,
  FloatText,
  Particle,
  PowerUp,
  Star,
} from "./types.js";
import { BOSSES } from "./levels.js";
import { blit, fx, sprite } from "./fx.js";
import type { Sprite } from "./fx.js";
import { drawEnemyPixel } from "./pixels.js";
import { CELL, pixelPaint, snap } from "./pixelize.js";
import { bossSprite, drawPixelSprite, miniBossSprite } from "./sprites.js";
export { drawBossPixel, drawMiniBossPixel } from "./sprites.js";

type Ctx = CanvasRenderingContext2D;

export const LEVEL_COLORS = ["#22d3ee", "#a3e635", "#fbbf24", "#e879f9"];

export function levelColor(level: number): string {
  const i = Math.min(Math.max(level, 1), 4) - 1;
  return LEVEL_COLORS[i] ?? "#22d3ee";
}

// ---------- Partikel laut ----------
// Latar (gradasi + dekorasi) ada di maps.ts dan digambar dari kanvas jadi.
// Di sini cuma titik-titik kecil berbentuk piksel persegi, tanpa arc / string alpha per frame.
let dotKey = "";
let dotFill: string[] = [];

export function drawStars(ctx: Ctx, stars: Star[], dot: string, count: number): void {
  if (dotKey !== dot) {
    dotKey = dot;
    dotFill = [0.14, 0.24, 0.36].map((a) => `rgba(${dot},${a})`);
  }
  const n = Math.min(stars.length, count);
  let cur = -1;
  for (let i = 0; i < n; i++) {
    const s = stars[i];
    const k = s.speed < 35 ? 0 : s.speed < 55 ? 1 : 2;
    if (k !== cur) {
      cur = k;
      ctx.fillStyle = dotFill[k];
    }
    ctx.fillRect(snap(s.x), snap(s.y), s.size * 1.6 > 2.6 ? CELL * 2 : CELL, s.size * 1.6 > 2.6 ? CELL * 2 : CELL);
  }
}

// ---------- Efek naik level ----------
// p: 0 (baru ambil power-up) sampai 1 (efek selesai)
export function drawLevelUp(
  ctx: Ctx,
  x: number,
  y: number,
  p: number,
  level: number,
): void {
  const color = levelColor(level);
  const ease = 1 - Math.pow(1 - p, 3);
  ctx.save();
  ctx.globalAlpha = Math.max(0, 1 - p);
  ctx.fillStyle = color;

  // cincin dari kotak-kotak kecil
  const ringR = 16 + ease * 56;
  const n = Math.max(12, Math.round(ringR / 2.5));
  const sz = p < 0.5 ? CELL * 2 : CELL;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    ctx.fillRect(snap(x + Math.cos(a) * ringR) - sz / 2, snap(y - 4 + Math.sin(a) * ringR) - sz / 2, sz, sz);
  }
  // delapan sinar pendek
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.4;
    const r0 = 22 + ease * 30;
    for (let k = 0; k < 3; k++) {
      const rr = r0 + k * 4 * (1 - p);
      ctx.fillRect(snap(x + Math.cos(a) * rr), snap(y - 4 + Math.sin(a) * rr), CELL, CELL);
    }
  }

  ctx.font = "10px 'Press Start 2P', ui-monospace, monospace";
  ctx.textAlign = "center";
  ctx.fillText(`SENJATA Lv ${level}`, x, y - 46 - ease * 18);
  ctx.restore();
}

// ---------- Musuh ----------
export function drawEnemy(ctx: Ctx, e: Enemy, t: number): void {
  drawEnemyPixel(ctx, e, t);
  drawHpBar(ctx, e);
}

// Gambar vektor asli. Tidak dipakai di game; jadi bahan alat pembuat sprite (tools/bake-pixels.cjs).
export function drawEnemyVector(ctx: Ctx, e: Enemy, t: number): void {
  ctx.save();
  ctx.translate(e.x, e.y);
  const hit = e.flash > 0;
  if (e.kind === 6) drawRanjau(ctx, e, t, hit);
  else if (e.kind === 5) drawCumi(ctx, e, t, hit);
  else if (e.kind === 4) drawBarakuda(ctx, e, t, hit);
  else if (e.kind === 3) drawPemancing(ctx, e, t, hit);
  else if (e.kind === 2) drawNautilus(ctx, e, t, hit);
  else if (e.kind === 1) drawUbur(ctx, e, t, hit);
  else drawSerpihan(ctx, e, t, hit);
  ctx.restore();
}

// Bar HP: muncul kalau musuh sudah kena tembak (musuh tank selalu tampil).
function drawHpBar(ctx: Ctx, e: Enemy): void {
  if (e.maxHp <= 1) return;
  if (e.hp >= e.maxHp && e.kind !== 2) return;
  const ratio = Math.max(0, e.hp / e.maxHp);
  const w = Math.max(e.r * 2, 24);
  const h = 4;
  const x = e.x - w / 2;
  const y = e.y - e.r - 12;
  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = ratio > 0.5 ? "#4ade80" : ratio > 0.25 ? "#fbbf24" : "#f43f5e";
  ctx.fillRect(x, y, w * ratio, h);
  ctx.restore();
}

// Teri: ikan kecil bergerombol. Menghadap ke bawah, ekor bergoyang.
function drawSerpihan(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const wag = Math.sin(t * 12 + e.phase) * r * 0.3;
  ctx.shadowColor = "#a78bfa";
  ctx.shadowBlur = fx.glow ? (8) : 0;
  ctx.fillStyle = hit ? "#ffffff" : "#6d28d9";
  ctx.strokeStyle = "#c4b5fd";
  ctx.lineWidth = 1.8;
  // ekor
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.6);
  ctx.lineTo(wag - r * 0.7, -r * 1.5);
  ctx.lineTo(wag + r * 0.7, -r * 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // badan
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.62, r * 1.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.shadowBlur = 0;
  // sirip samping dan garis sisik
  ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.4);
  ctx.lineTo(-r * 0.3, r * 0.5);
  ctx.moveTo(r * 0.3, -r * 0.4);
  ctx.lineTo(r * 0.3, r * 0.5);
  ctx.stroke();
  ctx.fillStyle = "#fef08a";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.28, r * 0.5, 2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawUbur(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  ctx.shadowColor = "#f472b6";
  ctx.shadowBlur = fx.glow ? (14) : 0;

  // tentakel
  ctx.strokeStyle = hit ? "#ffffff" : "#f9a8d4";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  for (let i = -1; i <= 1; i++) {
    const sx = i * r * 0.5;
    const sway = Math.sin(t * 5 + i * 1.3 + e.phase) * 6;
    ctx.beginPath();
    ctx.moveTo(sx, 2);
    ctx.quadraticCurveTo(sx + sway, r * 0.8, sx - sway * 0.5, r * 1.7);
    ctx.stroke();
  }

  // kubah
  ctx.fillStyle = hit ? "#ffffff" : "#be185d";
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.quadraticCurveTo(0, r * 0.5, -r, 0);
  ctx.closePath();
  ctx.fill();

  // mata
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fdf2f8";
  ctx.beginPath();
  ctx.arc(-r * 0.35, -r * 0.3, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(r * 0.35, -r * 0.3, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// Pemancing: ikan laut dalam. Umpan di bawahnya menyala terang sesaat
// sebelum dia menembak, jadi pemain bisa membaca kapan harus menghindar.
function drawPemancing(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const charge = e.fireCd > 0 && e.fireCd < 0.6 ? 1 - e.fireCd / 0.6 : 0;
  ctx.shadowColor = "#f87171";
  ctx.shadowBlur = fx.glow ? (14) : 0;

  // sirip samping
  ctx.fillStyle = hit ? "#ffffff" : "#b91c1c";
  ctx.strokeStyle = "#fca5a5";
  ctx.lineWidth = 1.5;
  for (const side of [-1, 1]) {
    const wave = Math.sin(t * 8 + e.phase) * 3;
    ctx.beginPath();
    ctx.moveTo(side * r * 0.8, -r * 0.2);
    ctx.lineTo(side * (r * 1.7), -r * 0.7 + wave);
    ctx.lineTo(side * (r * 1.5), r * 0.5 + wave);
    ctx.lineTo(side * r * 0.8, r * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // tangkai umpan
  const sway = Math.sin(t * 4 + e.phase) * 3;
  ctx.strokeStyle = "#fca5a5";
  ctx.lineWidth = 2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, r * 0.6);
  ctx.quadraticCurveTo(sway, r * 1.0, 0, r * 1.4);
  ctx.stroke();

  // badan
  ctx.fillStyle = hit ? "#ffffff" : "#7f1d1d";
  ctx.strokeStyle = "#f87171";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, r, r * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // mulut bergigi di bawah
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fee2e2";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = -3; i <= 3; i++) {
    const px = i * r * 0.2;
    ctx.moveTo(px, r * 0.45);
    ctx.lineTo(px + r * 0.08, r * 0.7);
    ctx.lineTo(px + r * 0.16, r * 0.45);
  }
  ctx.stroke();

  // mata
  ctx.fillStyle = "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.4, -r * 0.2, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // umpan menyala
  const glow = 0.35 + charge * 0.65;
  ctx.shadowColor = "#fecaca";
  ctx.shadowBlur = fx.glow ? (8 + charge * 22) : 0;
  ctx.fillStyle = `rgba(254, 226, 226, ${glow})`;
  ctx.beginPath();
  ctx.arc(0, r * 1.4, 3 + charge * 3, 0, Math.PI * 2);
  ctx.fill();
}

// Barakuda: ikan pemburu. Berhenti sebentar dan matanya berkedip merah, lalu
// menyambar lurus ke arah pemain. Menghindar ke samping saat dia membidik.
function drawBarakuda(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  if (e.mode === 2) ctx.rotate(Math.atan2(-e.vx, e.vy));
  const lock = e.mode === 1;
  const blink = lock && Math.sin(t * 34) > 0;

  if (e.mode === 2) {
    const tg = ctx.createLinearGradient(0, 0, 0, -r * 5);
    tg.addColorStop(0, "rgba(147, 197, 253, 0.5)");
    tg.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, 0);
    ctx.lineTo(0, -r * 5);
    ctx.lineTo(r * 0.5, 0);
    ctx.fill();
  }

  ctx.shadowColor = lock ? "#f87171" : "#60a5fa";
  ctx.shadowBlur = fx.glow ? (lock ? 16 : 10) : 0;
  ctx.fillStyle = hit ? "#ffffff" : "#1e3a8a";
  ctx.strokeStyle = "#93c5fd";
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, r * 1.7);
  ctx.quadraticCurveTo(r * 0.9, r * 0.4, r * 0.35, -r * 0.7);
  ctx.lineTo(r * 0.9, -r * 1.4);
  ctx.lineTo(0, -r * 1.0);
  ctx.lineTo(-r * 0.9, -r * 1.4);
  ctx.lineTo(-r * 0.35, -r * 0.7);
  ctx.quadraticCurveTo(-r * 0.9, r * 0.4, 0, r * 1.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(191, 219, 254, 0.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, r * 1.3);
  ctx.lineTo(0, -r * 0.6);
  ctx.stroke();

  ctx.fillStyle = blink || e.mode === 2 ? "#f87171" : "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.28, r * 0.55, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Cumi: penembak tiga arah. Ujung tentakel menyala sebelum menembak.
function drawCumi(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const charge = e.fireCd > 0 && e.fireCd < 0.6 ? 1 - e.fireCd / 0.6 : 0;
  ctx.shadowColor = "#818cf8";
  ctx.shadowBlur = fx.glow ? (14) : 0;

  // tentakel
  ctx.strokeStyle = hit ? "#ffffff" : "#6366f1";
  ctx.lineWidth = 2.4;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const sx = i * r * 0.26;
    const sway = Math.sin(t * 4 + i * 1.1 + e.phase) * 4;
    ctx.beginPath();
    ctx.moveTo(sx, r * 0.5);
    ctx.quadraticCurveTo(sx + sway, r * 1.1, sx * 1.6 + sway * 0.5, r * 1.6);
    ctx.stroke();
  }

  // sirip atas
  ctx.fillStyle = hit ? "#ffffff" : "#4338ca";
  ctx.strokeStyle = "#a5b4fc";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.9);
  ctx.lineTo(r * 0.9, -r * 0.7);
  ctx.lineTo(-r * 0.9, -r * 0.7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // mantel
  ctx.fillStyle = hit ? "#ffffff" : "#312e81";
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.2, r * 0.7, r * 1.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.fillStyle = "#67e8f9";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.3, -r * 0.1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // tiga titik bidik menyala
  if (charge > 0) {
    ctx.shadowColor = "#a5f3fc";
    ctx.shadowBlur = fx.glow ? (12) : 0;
    ctx.fillStyle = `rgba(207, 250, 254, ${0.3 + charge * 0.7})`;
    for (const k of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.arc(k * r * 0.55, r * 1.55, 2 + charge * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// Ranjau: bola berduri yang meledak jadi cincin peluru saat dihancurkan.
function drawRanjau(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const on = Math.sin(t * 6 + e.phase) > 0;

  // rantai pendek di atas
  ctx.strokeStyle = "#64748b";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, -r - 10);
  ctx.stroke();

  ctx.save();
  ctx.rotate(t * 0.8 + e.phase);
  ctx.fillStyle = hit ? "#ffffff" : "#94a3b8";
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(-3.2, -r + 1);
    ctx.lineTo(0, -r - 7);
    ctx.lineTo(3.2, -r + 1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const g = ctx.createRadialGradient(-r * 0.3, -r * 0.3, 1, 0, 0, r);
  g.addColorStop(0, hit ? "#ffffff" : "#64748b");
  g.addColorStop(1, hit ? "#ffffff" : "#1e293b");
  ctx.fillStyle = g;
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = "#f43f5e";
  ctx.shadowBlur = fx.glow ? (on ? 14 : 2) : 0;
  ctx.fillStyle = on ? "#fb7185" : "#7f1d1d";
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawNautilus(ctx: Ctx, e: Enemy, t: number, hit: boolean): void {
  const r = e.r;
  const damage = 1 - e.hp / e.maxHp;
  ctx.shadowColor = "#f59e0b";
  ctx.shadowBlur = fx.glow ? (16) : 0;

  // tentakel pendek di bawah
  ctx.strokeStyle = hit ? "#ffffff" : "#d97706";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  for (let i = -2; i <= 2; i++) {
    const sx = i * r * 0.28;
    const sway = Math.sin(t * 3 + i + e.phase) * 4;
    ctx.beginPath();
    ctx.moveTo(sx, r * 0.6);
    ctx.lineTo(sx + sway, r * 1.3);
    ctx.stroke();
  }

  // cangkang
  ctx.fillStyle = hit ? "#ffffff" : "#78350f";
  ctx.strokeStyle = "#fbbf24";
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // spiral yang pelan-pelan berputar
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "#fcd34d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const turns = Math.PI * 5;
  for (let a = 0; a <= turns; a += 0.2) {
    const rr = (a / turns) * r * 0.85;
    const px = Math.cos(a + t * 0.5) * rr;
    const py = Math.sin(a + t * 0.5) * rr;
    if (a === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // retakan bertambah tiap kena tembak
  const cracks = Math.floor(damage * 4);
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 2;
  for (let i = 0; i < cracks; i++) {
    const a = i * 2.1 + 0.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3);
    ctx.lineTo(Math.cos(a + 0.2) * r * 0.7, Math.sin(a + 0.2) * r * 0.7);
    ctx.lineTo(Math.cos(a - 0.1) * r, Math.sin(a - 0.1) * r);
    ctx.stroke();
  }
}

// ---------- Peluru ----------
// Tiap jenis peluru dilukis SEKALI ke sprite (lengkap dengan cahaya), lalu
// digambar dengan drawImage. Jauh lebih ringan daripada gradient + shadowBlur
// per peluru per frame, terutama saat layar penuh peluru.
function bulletSprite(b: Bullet, rk: number): Sprite {
  const pierce = b.pierce > 0 ? 1 : 0;
  const key = `b|${b.kind}|${b.level}|${b.accent}|${b.r}|${pierce}|${rk}`;
  const r = b.r;
  const half = b.kind === "trident" ? 30 : b.kind === "laser" ? 40 : b.kind === "pearl" ? r * 2 + 20 : b.kind === "bubble" ? r * 1.5 + 30 : b.kind === "needle" ? 38 : b.kind === "plasma" ? r * 1.75 + 10 : b.kind === "missile" ? r * 2 + 30 : r * 3.4 + 10;
  const ang = b.kind === "plasma" ? rk * (Math.PI / 4) : rk * (Math.PI / 12);
  return sprite(key, half * 2, half * 2, pixelPaint(half * 2, half * 2, (c) => {
    c.rotate(ang);
    if (b.kind === "needle") paintNeedle(c, b);
    else if (b.kind === "plasma") paintPlasma(c, b);
    else if (b.kind === "missile") paintMissile(c, b);
    else if (b.kind === "bolt") paintBolt(c, b);
    else if (b.kind === "trident") paintTrident(c, b);
    else if (b.kind === "laser") paintLaser(c, b);
    else if (b.kind === "pearl") paintPearl(c, b);
    else paintBubble(c, b);
  }));
}

export function drawBullet(ctx: Ctx, b: Bullet): void {
  // Arah dibulatkan ke kelipatan 15 derajat (sprite pixel tidak diputar halus);
  // plasma berputar lewat 8 bingkai; bola (gelembung, mutiara) tidak perlu diputar.
  let rk = 0;
  if (b.kind === "plasma") rk = Math.floor(b.age * 8) % 8;
  else if (b.kind !== "bubble" && b.kind !== "pearl") rk = Math.round(Math.atan2(b.vx, -b.vy) / (Math.PI / 12));
  blit(ctx, bulletSprite(b, rk), b.x, b.y);
}

// Gelembung (Kolibri): bola bening berkilap, ekornya gelembung kecil.
function paintBubble(c: Ctx, b: Bullet): void {
  const col = levelColor(b.level);
  const r = b.r * 1.5;
  c.fillStyle = "rgba(207, 250, 254, 0.45)";
  for (let i = 1; i <= 2 + (b.level >= 3 ? 1 : 0); i++) {
    c.beginPath();
    c.arc(Math.sin(i * 2) * 1.5, r + i * 7, Math.max(1, r * (0.45 - i * 0.1)), 0, Math.PI * 2);
    c.fill();
  }
  c.shadowColor = col;
  c.shadowBlur = 8 + b.level * 2;
  const g = c.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  g.addColorStop(0.45, "rgba(207, 250, 254, 0.45)");
  g.addColorStop(1, "rgba(34, 211, 238, 0.2)");
  c.fillStyle = g;
  c.strokeStyle = col;
  c.lineWidth = 1.6;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.shadowBlur = 0;
  c.strokeStyle = "rgba(255, 255, 255, 0.9)";
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(0, 0, r * 0.68, Math.PI * 1.1, Math.PI * 1.55);
  c.stroke();
}

// Harpun (Hiu): tipis dan sangat cepat, ekornya panjang.
function paintNeedle(c: Ctx, b: Bullet): void {
  const r = b.r;
  const tg = c.createLinearGradient(0, 0, 0, 30);
  tg.addColorStop(0, b.accent);
  tg.addColorStop(1, "rgba(255, 255, 255, 0)");
  c.globalAlpha = 0.6;
  c.fillStyle = tg;
  c.fillRect(-r * 0.45, 0, r * 0.9, 30);
  c.globalAlpha = 1;
  c.shadowColor = b.accent;
  c.shadowBlur = 8;
  c.fillStyle = b.accent;
  c.beginPath();
  c.moveTo(0, -r * 5);
  c.lineTo(r * 0.8, 0);
  c.lineTo(0, r * 2);
  c.lineTo(-r * 0.8, 0);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#ffffff";
  c.fillRect(-r * 0.25, -r * 3, r * 0.5, r * 4);
}

// Gelembung besar (Paus): bening dengan inti hangat. Yang bisa menembus punya cincin luar.
function paintPlasma(c: Ctx, b: Bullet): void {
  const r = b.r;
  c.shadowColor = b.accent;
  c.shadowBlur = 14;
  const g = c.createRadialGradient(-r * 0.4, -r * 0.4, 1, 0, 0, r * 1.5);
  g.addColorStop(0, "rgba(255, 255, 255, 0.95)");
  g.addColorStop(0.35, "rgba(254, 215, 170, 0.5)");
  g.addColorStop(0.8, "rgba(251, 146, 60, 0.35)");
  g.addColorStop(1, "rgba(251, 146, 60, 0.85)");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r * 1.5, 0, Math.PI * 2);
  c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = "rgba(255, 237, 213, 0.9)";
  c.lineWidth = 1.4;
  c.beginPath();
  c.arc(0, 0, r * 1.45, 0, Math.PI * 2);
  c.stroke();
  c.beginPath();
  c.arc(0, 0, r * 1.0, Math.PI * 1.1, Math.PI * 1.7);
  c.stroke();
  if (b.pierce > 0) {
    c.setLineDash([4, 5]);
    c.beginPath();
    c.arc(0, 0, r * 1.75, 0, Math.PI * 2);
    c.stroke();
    c.setLineDash([]);
  }
}

// Torpedo (Siluman): badan logam dengan baling-baling dan jejak gelembung.
function paintMissile(c: Ctx, b: Bullet): void {
  const r = b.r;
  c.fillStyle = "rgba(207, 250, 254, 0.5)";
  for (let i = 1; i <= 4; i++) {
    c.beginPath();
    c.arc(Math.sin(i * 1.7) * 2, r * 2 + i * 6, Math.max(0.8, 2.6 - i * 0.5), 0, Math.PI * 2);
    c.fill();
  }
  c.shadowColor = b.accent;
  c.shadowBlur = 10;
  const g = c.createLinearGradient(-r, 0, r, 0);
  g.addColorStop(0, "#6b7280");
  g.addColorStop(0.5, "#e5e7eb");
  g.addColorStop(1, "#6b7280");
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, -r * 3.4);
  c.quadraticCurveTo(r * 1.1, -r * 2.2, r * 1.0, -r * 0.4);
  c.lineTo(r * 1.0, r * 1.8);
  c.lineTo(-r * 1.0, r * 1.8);
  c.lineTo(-r * 1.0, -r * 0.4);
  c.quadraticCurveTo(-r * 1.1, -r * 2.2, 0, -r * 3.4);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = b.accent;
  c.fillRect(-r * 1.0, -r * 0.9, r * 2, r * 0.7);
  c.beginPath();
  c.moveTo(-r * 1.0, r * 1.0);
  c.lineTo(-r * 2.1, r * 2.3);
  c.lineTo(-r * 1.0, r * 1.8);
  c.moveTo(r * 1.0, r * 1.0);
  c.lineTo(r * 2.1, r * 2.3);
  c.lineTo(r * 1.0, r * 1.8);
  c.fill();
  c.strokeStyle = "#f5f3ff";
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(-r * 1.1, r * 1.9);
  c.lineTo(r * 1.1, r * 1.9);
  c.stroke();
}

// Sengatan listrik (Belut): garis zigzag bercahaya.
// Trisula: tiga mata tombak, ujung ke atas.
function paintTrident(c: Ctx, b: Bullet): void {
  c.lineCap = "round";
  c.lineJoin = "round";
  c.shadowColor = b.accent;
  c.shadowBlur = 10;
  c.strokeStyle = b.accent;
  c.lineWidth = 2.6;
  c.beginPath();
  c.moveTo(0, 9);
  c.lineTo(0, -11);
  c.moveTo(-5.5, -8);
  c.lineTo(-5.5, 0);
  c.quadraticCurveTo(-5.5, 4, 0, 4);
  c.quadraticCurveTo(5.5, 4, 5.5, 0);
  c.lineTo(5.5, -8);
  c.stroke();
  c.shadowBlur = 0;
  c.fillStyle = "#f8fafc";
  for (const x of [-5.5, 0, 5.5]) {
    const top = x === 0 ? -14 : -11;
    c.beginPath();
    c.moveTo(x - 2.2, top + 4);
    c.lineTo(x, top);
    c.lineTo(x + 2.2, top + 4);
    c.closePath();
    c.fill();
  }
}

// Sinar naga: garis panjang meruncing, inti putih.
function paintLaser(c: Ctx, b: Bullet): void {
  const g = c.createLinearGradient(0, 24, 0, -14);
  g.addColorStop(0, "rgba(45, 212, 191, 0)");
  g.addColorStop(0.7, b.accent);
  g.addColorStop(1, "#ffffff");
  c.shadowColor = b.accent;
  c.shadowBlur = 10;
  c.fillStyle = g;
  c.beginPath();
  c.moveTo(0, -14);
  c.lineTo(b.r * 1.1, 4);
  c.lineTo(b.r * 0.5, 24);
  c.lineTo(-b.r * 0.5, 24);
  c.lineTo(-b.r * 1.1, 4);
  c.closePath();
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = "#f0fdfa";
  c.fillRect(-0.7, -10, 1.4, 20);
}

// Mutiara: bola mengilap bercahaya, cincin tanda ledakan area.
function paintPearl(c: Ctx, b: Bullet): void {
  const r = b.r;
  const halo = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.2);
  halo.addColorStop(0, "rgba(240, 171, 252, 0.55)");
  halo.addColorStop(1, "rgba(240, 171, 252, 0)");
  c.fillStyle = halo;
  c.beginPath();
  c.arc(0, 0, r * 2.2, 0, Math.PI * 2);
  c.fill();
  const g = c.createRadialGradient(-r * 0.35, -r * 0.35, 0.5, 0, 0, r);
  g.addColorStop(0, "#ffffff");
  g.addColorStop(0.6, b.accent);
  g.addColorStop(1, "#a21caf");
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "rgba(255,255,255,0.5)";
  c.lineWidth = 1;
  c.beginPath();
  c.arc(0, 0, r + 2.5, 0, Math.PI * 2);
  c.stroke();
}

function paintBolt(c: Ctx, b: Bullet): void {
  const r = b.r;
  const pts: [number, number][] = [
    [0, -r * 3.4],
    [r * 0.9, -r * 1.6],
    [-r * 0.9, -r * 0.2],
    [r * 0.8, r * 1.4],
    [0, r * 3.2],
  ];
  const line = (): void => {
    c.beginPath();
    c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  };
  c.lineJoin = "round";
  c.lineCap = "round";
  c.shadowColor = b.accent;
  c.shadowBlur = 12;
  c.strokeStyle = b.accent;
  c.lineWidth = r * 1.1;
  line();
  c.stroke();
  c.shadowBlur = 0;
  c.strokeStyle = "#fffbeb";
  c.lineWidth = r * 0.4;
  line();
  c.stroke();
}

// Peluru musuh: bola merah berduri yang berputar. Sengaja beda bentuk dan
// warna dari peluru pemain supaya langsung kebaca sebagai bahaya.
export function drawEnemyBullet(ctx: Ctx, b: EnemyBullet, t: number): void {
  const half = b.r + 14;
  const f = ((Math.floor(t * 6) % 2) + 2) % 2; // berputar 45 derajat bergantian
  const s = sprite(`eb|${b.r}|${f}`, half * 2, half * 2, pixelPaint(half * 2, half * 2, (c) => {
    c.rotate(f * (Math.PI / 4));
    const halo = c.createRadialGradient(0, 0, b.r * 0.5, 0, 0, half);
    halo.addColorStop(0, "rgba(244, 63, 94, 0.5)");
    halo.addColorStop(1, "rgba(244, 63, 94, 0)");
    c.fillStyle = halo;
    c.fillRect(-half, -half, half * 2, half * 2);

    c.fillStyle = "#fb7185";
    for (let i = 0; i < 4; i++) {
      c.rotate(Math.PI / 2);
      c.beginPath();
      c.moveTo(-2, -b.r);
      c.lineTo(0, -b.r - 5);
      c.lineTo(2, -b.r);
      c.closePath();
      c.fill();
    }
    const g = c.createRadialGradient(0, 0, 1, 0, 0, b.r + 1);
    g.addColorStop(0, "#fff1f2");
    g.addColorStop(0.5, "#fb7185");
    g.addColorStop(1, "#be123c");
    c.fillStyle = g;
    c.beginPath();
    c.arc(0, 0, b.r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = "rgba(76, 5, 25, 0.9)";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(0, 0, b.r + 0.5, 0, Math.PI * 2);
    c.stroke();
  }));
  blit(ctx, s, b.x, b.y);
}

// ---------- Skor: teks melayang dan kombo ----------
export function drawFloatTexts(ctx: Ctx, items: FloatText[]): void {
  ctx.save();
  ctx.font = "8px 'Press Start 2P', ui-monospace, monospace";
  ctx.textAlign = "center";
  for (const f of items) {
    ctx.globalAlpha = Math.min(1, f.life * 2.5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}

export function drawCombo(
  ctx: Ctx,
  width: number,
  combo: number,
  mult: number,
  timeLeft: number,
): void {
  if (combo < 2) return;
  ctx.save();
  ctx.textAlign = "right";
  ctx.fillStyle = mult >= 3 ? "#fbbf24" : "#e2e8f0";
  ctx.font = "9px 'Press Start 2P', ui-monospace, monospace";
  ctx.fillText(`KOMBO ${combo}`, width - 12, 26);
  ctx.font = "14px 'Press Start 2P', ui-monospace, monospace";
  ctx.fillText(`x${mult}`, width - 12, 48);
  ctx.fillStyle = "rgba(148, 163, 184, 0.35)";
  ctx.fillRect(width - 72, 54, 60, 3);
  ctx.fillStyle = mult >= 3 ? "#fbbf24" : "#67e8f9";
  ctx.fillRect(width - 72, 54, 60 * Math.max(0, Math.min(1, timeLeft)), 3);
  ctx.restore();
}

export const POWER_COLOR: Record<string, string> = {
  gun: "#a3e635",
  shield: "#38bdf8",
  slow: "#a78bfa",
  magnet: "#fb923c",
};

// Lambang di tengah power-up / HUD, dari kotak-kotak (u = ukuran satu kotak).
function paintGlyph(c: Ctx, kind: string, u: number): void {
  c.fillStyle = "#ffffff";
  const R = (x: number, y: number, w: number, h: number): void => c.fillRect(x * u, y * u, w * u, h * u);
  if (kind === "shield") {
    R(-3, -4, 6, 4);
    R(-3, 0, 6, 1);
    R(-2, 1, 4, 1);
    R(-1, 2, 2, 1);
  } else if (kind === "slow") {
    R(-3, -4, 6, 1); // jam pasir
    R(-2, -3, 4, 1);
    R(-1, -2, 2, 1);
    R(-1, -1, 2, 2);
    R(-1, 1, 2, 1);
    R(-2, 2, 4, 1);
    R(-3, 3, 6, 1);
  } else if (kind === "magnet") {
    R(-4, -3, 3, 4); // tapal kuda
    R(1, -3, 3, 4);
    R(-4, 1, 8, 2);
    c.fillStyle = "#fca5a5";
    R(-4, -3, 3, 1);
    R(1, -3, 3, 1);
  } else {
    R(-4, -1, 8, 2); // plus
    R(-1, -4, 2, 8);
  }
}

export function drawPowerUp(ctx: Ctx, p: PowerUp, t: number): void {
  // berdenyut lewat dua ukuran; dilukis sekali per jenis dan ukuran
  const r = Math.round(p.r + (Math.sin(t * 6 + p.phase) > 0 ? 1.5 : -1.5));
  const size = r * 2 + 16;
  const col = POWER_COLOR[p.kind] ?? POWER_COLOR.gun;
  const s = sprite(
    `pu|${p.kind}|${r}`,
    size,
    size,
    pixelPaint(size, size, (c) => {
      c.fillStyle = col;
      c.strokeStyle = "#ffffff";
      c.lineWidth = 2;
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI * 2);
      c.fill();
      c.stroke();
      paintGlyph(c, p.kind, 1.7);
    }),
  );
  blit(ctx, s, p.x, p.y);
}

// Cincin perisai: satu lingkar kotak per muatan, celahnya berputar.
export function drawShieldRing(ctx: Ctx, x: number, y: number, r: number, charges: number, t: number): void {
  ctx.save();
  for (let ring = 0; ring < charges; ring++) {
    const rr = r + ring * 5;
    const n = Math.round(rr * 1.1);
    ctx.fillStyle = ring === 0 ? "#7dd3fc" : "#e0f2fe";
    const off = Math.floor(t * 6 * (ring ? -1 : 1));
    for (let i = 0; i < n; i++) {
      if ((((i + off) % 3) + 3) % 3 === 0) continue;
      const a = (i / n) * Math.PI * 2;
      ctx.fillRect(snap(x + Math.cos(a) * rr) - CELL, snap(y + Math.sin(a) * rr) - CELL, CELL * 2, CELL * 2);
    }
  }
  ctx.restore();
}

// Medan magnet: titik-titik yang bergerak ke dalam.
export function drawMagnetField(ctx: Ctx, x: number, y: number, t: number): void {
  ctx.save();
  ctx.fillStyle = "#fb923c";
  ctx.globalAlpha = 0.7;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + t * 0.8;
    const rr = 60 - ((t * 40 + i * 9) % 40);
    ctx.fillRect(snap(x + Math.cos(a) * rr), snap(y + Math.sin(a) * rr), CELL, CELL);
  }
  ctx.restore();
}

// Efek aktif: ikon kecil di kiri bawah dengan bar sisa waktu.
export function drawEffectHud(ctx: Ctx, _w: number, h: number, shield: number, chrono: number, magnet: number): void {
  const items: { kind: string; ratio: number; label: string }[] = [];
  if (shield > 0) items.push({ kind: "shield", ratio: 1, label: `x${shield}` });
  if (chrono > 0) items.push({ kind: "slow", ratio: chrono / 5, label: "" });
  if (magnet > 0) items.push({ kind: "magnet", ratio: magnet / 8, label: "" });
  if (!items.length) return;
  ctx.save();
  items.forEach((it, i) => {
    const x = 22 + i * 32;
    const y = h - 60;
    ctx.fillStyle = "#04101c";
    ctx.fillRect(x - 12, y - 12, 24, 24);
    ctx.fillStyle = POWER_COLOR[it.kind];
    ctx.fillRect(x - 10, y - 10, 20, 20);
    ctx.save();
    ctx.translate(x, y);
    paintGlyph(ctx, it.kind, 1.5);
    ctx.restore();
    ctx.fillStyle = "#04101c";
    ctx.fillRect(x - 12, y + 13, 24, 5);
    ctx.fillStyle = POWER_COLOR[it.kind];
    ctx.fillRect(x - 11, y + 14, Math.max(1, Math.round(22 * it.ratio)), 3);
    if (it.label) {
      ctx.fillStyle = "#fff";
      ctx.font = "7px 'Press Start 2P', ui-monospace, monospace";
      ctx.fillText(it.label, x - 6, y - 15);
    }
  });
  ctx.restore();
}

export function drawParticles(ctx: Ctx, ps: Particle[]): void {
  for (const p of ps) {
    ctx.globalAlpha = Math.ceil(Math.max(p.life * 1.6, 0) * 3) / 3; // pudar berundak
    ctx.fillStyle = p.color;
    ctx.fillRect(snap(p.x), snap(p.y), CELL, CELL);
  }
  ctx.globalAlpha = 1;
}
// ---------- Bos ----------
// Warna berubah tiap fase. Bagian yang menyerang menyala terang sesaat sebelum
// menembak, jadi pemain bisa membaca serangannya.
// Bos bergambar pixel sesuai map (seni yang sama dengan di menu).
// Kind 0 dan 1 = mini bos (level 5, 10), kind 2 = bos akhir (level 15).
function bossSpr(b: Boss, tint: string | null): Sprite {
  const final = b.kind === 2;
  const art = final ? bossSprite(b.art) : miniBossSprite(b.art);
  const px = final ? 6 : 5;
  const w = Math.max(...art.rows.map((r) => r.length));
  const h = art.rows.length;
  return sprite(`boss:${final ? "f" : "m"}:${b.art}:${tint ?? "n"}`, w * px + 2, h * px + 2, (c) =>
    drawPixelSprite(c, art, 0, 0, px, tint ?? false),
  );
}

function drawBossArt(ctx: Ctx, b: Boss, t: number): void {
  const r = b.r;
  const col = b.phase === 1 ? "#67e8f9" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const main = bossSpr(b, null);
  const bob = b.mode === 0 ? Math.sin(t * 2.4) * 2 : 0;
  const x = Math.round(b.x - main.w / 2);
  const y = Math.round(b.y + bob - main.h / 2);

  // jalur bahaya: bos membidik, lalu menyambar lurus ke bawah
  if (b.mode === 1 && Math.sin(t * 36) > 0) {
    ctx.fillStyle = "rgba(244, 63, 94, 0.28)";
    ctx.fillRect(b.tx - 14, b.y + r, 28, 560);
  }

  // jejak saat menyambar
  if (b.mode === 2) {
    ctx.globalAlpha = 0.22;
    for (let i = 1; i <= 3; i++) ctx.drawImage(main.cv, x, y - i * r * 0.55, main.w, main.h);
    ctx.globalAlpha = 1;
  }

  ctx.shadowColor = col;
  ctx.shadowBlur = fx.glow ? 18 : 0;
  ctx.drawImage((b.flash > 0 ? bossSpr(b, "#ffffff") : main).cv, x, y, main.w, main.h);
  ctx.shadowBlur = 0;

  // fase 3: berkedip merah supaya terasa genting (tanpa glow, jadi hemat di HP lemah)
  if (b.phase === 3 && b.flash <= 0) {
    ctx.globalAlpha = 0.12 + 0.1 * Math.sin(t * 9);
    ctx.drawImage(bossSpr(b, "#ff3b3b").cv, x, y, main.w, main.h);
    ctx.globalAlpha = 1;
  }

  // jelang menembak: bola cahaya membesar di depan mulut/senjata
  if (b.mode === 0 && b.fireCd > 0 && b.fireCd < 0.5) {
    const charge = 1 - b.fireCd / 0.5;
    ctx.globalAlpha = 0.4 + 0.5 * charge;
    ctx.fillStyle = col;
    const cs = snap(6 + charge * 14);
    ctx.fillRect(snap(b.x - cs / 2), snap(b.y + r * 0.75 - cs / 2), cs, cs);
    ctx.globalAlpha = 1;
  }
}

export function drawBoss(ctx: Ctx, b: Boss, t: number): void {
  if (b.art) {
    drawBossArt(ctx, b, t);
    return;
  }
  if (b.kind === 0) drawBossFish(ctx, b, t);
  else if (b.kind === 1) drawBossMarlin(ctx, b, t);
  else drawKraken(ctx, b, t);
}

// Anomali Ikan: ikan raksasa bermutasi dengan bintik cahaya, mata tak sama,
// dan mulut bergigi. Menyambar ke bawah saat mulutnya berkedip.
function drawBossFish(ctx: Ctx, b: Boss, t: number): void {
  const hit = b.flash > 0;
  const col = b.phase === 1 ? "#2dd4bf" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const dark = b.phase === 1 ? "#042f2e" : b.phase === 2 ? "#431407" : "#450a0a";
  const r = b.r;
  const charge = b.fireCd > 0 && b.fireCd < 0.5 ? 1 - b.fireCd / 0.5 : 0;
  const warn = b.mode === 1 ? (Math.sin(t * 36) > 0 ? 1 : 0.2) : 0;

  ctx.save();
  ctx.translate(b.x, b.y);

  if (b.mode === 2) {
    const tg = ctx.createLinearGradient(0, 0, 0, -r * 3);
    tg.addColorStop(0, "rgba(94, 234, 212, 0.45)");
    tg.addColorStop(1, "rgba(94, 234, 212, 0)");
    ctx.fillStyle = tg;
    ctx.fillRect(-r * 0.8, -r * 3, r * 1.6, r * 3);
  }

  ctx.shadowColor = col;
  ctx.shadowBlur = fx.glow ? (22) : 0;

  // ekor besar di atas
  const wag = Math.sin(t * 4) * r * 0.25;
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.3, -r * 0.8);
  ctx.lineTo(wag - r * 1.0, -r * 1.9);
  ctx.lineTo(wag, -r * 1.55);
  ctx.lineTo(wag + r * 1.0, -r * 1.9);
  ctx.lineTo(r * 0.3, -r * 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // sirip samping bergerigi
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.9, -r * 0.5);
    ctx.lineTo(side * r * 1.7, -r * 0.1 + Math.sin(t * 3 + side) * 5);
    ctx.lineTo(side * r * 1.35, r * 0.15);
    ctx.lineTo(side * r * 1.8, r * 0.5);
    ctx.lineTo(side * r * 0.95, r * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // badan
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.05, r * 1.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // bintik anomali yang berdenyut
  ctx.shadowBlur = 0;
  const spots: [number, number, number][] = [
    [-0.5, -0.5, 6],
    [0.45, -0.35, 8],
    [-0.15, -0.9, 5],
    [0.6, 0.1, 5],
    [-0.65, 0.05, 7],
  ];
  spots.forEach(([sx, sy, sr], i) => {
    ctx.globalAlpha = 0.35 + Math.sin(t * 3 + i * 1.3) * 0.25;
    ctx.fillStyle = i % 2 ? "#a3e635" : col;
    ctx.beginPath();
    ctx.arc(sx * r, sy * r, sr, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.globalAlpha = 1;

  // mulut bergigi di bawah
  const open = 0.15 + Math.max(charge, warn) * 0.35;
  ctx.fillStyle = `rgba(254, 240, 138, ${0.15 + Math.max(charge, warn) * 0.8})`;
  ctx.shadowColor = "#fde047";
  ctx.shadowBlur = fx.glow ? (Math.max(charge, warn) * 24) : 0;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.82, r * 0.62, r * open + 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fefce8";
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(i * r * 0.17 - 4, r * 0.7);
    ctx.lineTo(i * r * 0.17, r * 0.7 + 9 + (i % 2 ? 3 : 0));
    ctx.lineTo(i * r * 0.17 + 4, r * 0.7);
    ctx.fill();
  }

  // mata tak sama besar
  ctx.fillStyle = "#fef9c3";
  ctx.beginPath();
  ctx.arc(-r * 0.4, r * 0.18, r * 0.2, 0, Math.PI * 2);
  ctx.arc(r * 0.42, r * 0.22, r * 0.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(-r * 0.42, r * 0.04, 3, r * 0.28);
  ctx.fillRect(r * 0.4, r * 0.12, 2.4, r * 0.2);
  ctx.restore();
}

// Anomali Marlin: ikan pedang raksasa. Pedang di bawah menyala sebelum menusuk.
function drawBossMarlin(ctx: Ctx, b: Boss, t: number): void {
  const hit = b.flash > 0;
  const col = b.phase === 1 ? "#60a5fa" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const dark = b.phase === 1 ? "#172554" : b.phase === 2 ? "#431407" : "#450a0a";
  const r = b.r;
  const warn = b.mode === 1 ? (Math.sin(t * 40) > 0 ? 1 : 0.25) : 0;
  const swordLen = r * 1.7;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = col;
  ctx.shadowBlur = fx.glow ? (20) : 0;

  if (b.mode === 2) {
    const tg = ctx.createLinearGradient(0, 0, 0, -r * 4);
    tg.addColorStop(0, "rgba(147, 197, 253, 0.5)");
    tg.addColorStop(1, "rgba(147, 197, 253, 0)");
    ctx.fillStyle = tg;
    ctx.fillRect(-r * 0.6, -r * 4, r * 1.2, r * 4);
  }

  // ekor bercabang di atas
  const wag = Math.sin(t * 5) * r * 0.2;
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-r * 0.15, -r * 1.3);
  ctx.lineTo(wag - r * 0.95, -r * 2.1);
  ctx.lineTo(wag - r * 0.25, -r * 1.7);
  ctx.lineTo(wag, -r * 1.95);
  ctx.lineTo(wag + r * 0.25, -r * 1.7);
  ctx.lineTo(wag + r * 0.95, -r * 2.1);
  ctx.lineTo(r * 0.15, -r * 1.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // sirip dada menyapu ke belakang
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * r * 0.35, r * 0.2);
    ctx.lineTo(side * r * 1.5, -r * 0.55 + Math.sin(t * 6 + side) * 4);
    ctx.lineTo(side * r * 0.5, -r * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // pedang
  const sg = ctx.createLinearGradient(0, r * 0.9, 0, r * 0.9 + swordLen);
  sg.addColorStop(0, hit ? "#ffffff" : "#e2e8f0");
  sg.addColorStop(1, warn > 0 ? "#ffffff" : col);
  ctx.fillStyle = sg;
  ctx.shadowBlur = fx.glow ? (10 + warn * 26) : 0;
  ctx.shadowColor = warn > 0 ? "#fef08a" : col;
  ctx.beginPath();
  ctx.moveTo(-r * 0.14, r * 0.85);
  ctx.lineTo(0, r * 0.9 + swordLen);
  ctx.lineTo(r * 0.14, r * 0.85);
  ctx.closePath();
  ctx.fill();

  // badan memanjang
  ctx.shadowColor = col;
  ctx.shadowBlur = fx.glow ? (20) : 0;
  const bg = ctx.createLinearGradient(-r * 0.7, 0, r * 0.7, 0);
  bg.addColorStop(0, dark);
  bg.addColorStop(0.5, hit ? "#ffffff" : col);
  bg.addColorStop(1, dark);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.1, r * 0.7, r * 1.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // garis belang
  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const y = -r * 0.9 + i * r * 0.4;
    const w = r * 0.6 * Math.sqrt(Math.max(0, 1 - ((y + r * 0.1) / (r * 1.35)) ** 2));
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // mata
  ctx.fillStyle = warn > 0 ? "#fef08a" : "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.4, r * 0.7, r * 0.11, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// ---------- Boss: Kraken Kosmik ----------
// Warna berubah tiap fase (ungu, oranye, merah). Mata menyala terang sesaat
// sebelum menembak, jadi pemain bisa membaca serangannya.
function drawKraken(ctx: Ctx, b: Boss, t: number): void {
  const hit = b.flash > 0;
  const col = b.phase === 1 ? "#a78bfa" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  const dark = b.phase === 1 ? "#3b0764" : b.phase === 2 ? "#7c2d12" : "#7f1d1d";
  const r = b.r;
  const charge = b.fireCd > 0 && b.fireCd < 0.5 ? 1 - b.fireCd / 0.5 : 0;

  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.shadowColor = col;
  ctx.shadowBlur = fx.glow ? (22) : 0;

  // tentakel
  ctx.lineCap = "round";
  for (let i = 0; i < 8; i++) {
    const sx = (i - 3.5) * r * 0.26;
    const sway = Math.sin(t * 2.4 + i * 0.8) * 10;
    ctx.strokeStyle = hit ? "#ffffff" : col;
    ctx.lineWidth = 6 - Math.abs(i - 3.5) * 0.45;
    ctx.beginPath();
    ctx.moveTo(sx, r * 0.35);
    ctx.quadraticCurveTo(sx + sway, r * 1.1, sx - sway * 0.6, r * 1.7);
    ctx.stroke();
  }

  // duri mahkota
  ctx.fillStyle = hit ? "#ffffff" : col;
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + 0.35 + (i / 4) * (Math.PI - 0.7);
    const bx = Math.cos(a) * r * 0.95;
    const by = Math.sin(a) * r * 0.95;
    ctx.beginPath();
    ctx.moveTo(bx - Math.cos(a + 1.57) * 5, by - Math.sin(a + 1.57) * 5);
    ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3);
    ctx.lineTo(bx + Math.cos(a + 1.57) * 5, by + Math.sin(a + 1.57) * 5);
    ctx.closePath();
    ctx.fill();
  }

  // kubah
  ctx.fillStyle = hit ? "#ffffff" : dark;
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, r, Math.PI, 0);
  ctx.quadraticCurveTo(0, r * 0.7, -r, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // bintik cahaya di kubah
  ctx.shadowBlur = 0;
  ctx.fillStyle = col;
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + 0.5 + i * 0.44;
    const pr = r * (0.55 + (i % 2) * 0.2);
    ctx.globalAlpha = 0.35 + Math.sin(t * 3 + i) * 0.2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * pr, Math.sin(a) * pr - r * 0.05, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // mata
  ctx.shadowColor = "#fef08a";
  ctx.shadowBlur = fx.glow ? (8 + charge * 22) : 0;
  ctx.fillStyle = charge > 0 ? "#fffbeb" : "#fde047";
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * r * 0.38, -r * 0.1, r * (0.14 + charge * 0.06), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawBossBar(ctx: Ctx, b: Boss): void {
  const x = 96;
  const y = 20;
  const w = 156;
  const h = 8;
  const ratio = Math.max(0, b.hp / b.maxHp);
  const col = b.phase === 1 ? "#a78bfa" : b.phase === 2 ? "#fb923c" : "#f43f5e";
  ctx.save();
  ctx.textAlign = "center";
  ctx.font = "7px 'Press Start 2P', ui-monospace, monospace";
  ctx.fillStyle = "#cbd5e1";
  ctx.fillText((b.title || BOSSES[b.kind]?.name || "BOS").toUpperCase(), x + w / 2, y - 5);
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.fillRect(x - 1, y - 1, w + 2, h + 2);
  ctx.fillStyle = col;
  ctx.fillRect(x, y, w * ratio, h);
  ctx.strokeStyle = "rgba(226, 232, 240, 0.6)";
  ctx.lineWidth = 1;
  ctx.strokeRect(x - 0.5, y - 0.5, w + 1, h + 1);
  ctx.restore();
}

// ---------- Banner peringatan / pengumuman ----------
export function drawBanner(ctx: Ctx, w: number, h: number, bn: Banner): void {
  const p = 1 - bn.life / bn.total;
  const a = Math.min(p * 6, 1) * Math.min(bn.life * 3, 1);
  if (a <= 0) return;
  const pulse = bn.color === "#f43f5e" ? 0.75 + Math.sin(p * 40) * 0.25 : 1;
  ctx.save();
  ctx.globalAlpha = a * pulse;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.font = "16px 'Press Start 2P', ui-monospace, monospace";
  ctx.lineWidth = 6;
  ctx.strokeStyle = "rgba(15, 23, 42, 0.9)";
  ctx.strokeText(bn.text, w / 2, h * 0.32, w - 24);
  ctx.fillStyle = bn.color;
  ctx.fillText(bn.text, w / 2, h * 0.32, w - 24);
  ctx.font = "8px 'Press Start 2P', ui-monospace, monospace";
  ctx.lineWidth = 4;
  ctx.strokeText(bn.sub, w / 2, h * 0.32 + 24, w - 24);
  ctx.fillStyle = "#e2e8f0";
  ctx.fillText(bn.sub, w / 2, h * 0.32 + 24, w - 24);
  ctx.restore();
}

// ---------- Penanda level dan senjata ----------
export function drawLevelBar(ctx: Ctx, w: number, ratio: number, color: string): void {
  ctx.save();
  ctx.fillStyle = "rgba(148, 163, 184, 0.18)";
  ctx.fillRect(0, 0, w, 3);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w * Math.max(0, Math.min(1, ratio)), 3);
  ctx.restore();
}

export function drawWeaponPips(ctx: Ctx, h: number, weapon: number): void {
  ctx.save();
  ctx.font = "7px 'Press Start 2P', ui-monospace, monospace";
  ctx.fillStyle = "rgba(148, 163, 184, 0.8)";
  ctx.fillText("Senjata", 12, h - 24);
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = i < weapon ? levelColor(weapon) : "rgba(148, 163, 184, 0.25)";
    ctx.fillRect(12 + i * 13, h - 18, 10, 4);
  }
  ctx.restore();
}
