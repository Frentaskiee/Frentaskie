// Mesin bos berfase: tiap bos punya skrip sendiri (per id seni pixel). Skrip
// membaca b.phase (1..3, naik saat HP 66% dan 33%) lalu memilih gerak dan serangan.
// Bos yang belum punya skrip memakai perilaku lama di main.ts.
// Menambah bos baru = tambah satu objek di BOSS_SCRIPTS.

import type { Boss, Strike } from "./types.js";

type Ctx = CanvasRenderingContext2D;

// Yang dipinjamkan main.ts ke skrip (supaya skrip tidak perlu tahu isi main.ts).
export interface BossHost {
  W: number;
  H: number;
  player: { x: number; y: number };
  rand(): number;
  bullet(x: number, y: number, angle: number, speed: number, r?: number): void;
  minion(kind: number, x: number, y: number): void;
  shake(s: number): void;
  warn(): void;
  shot(): void;
  pull(x: number, y: number, speed: number, dt: number): void; // tarik kapal ke satu titik
}

export interface BossScript {
  update(b: Boss, dt: number, h: BossHost): void;
}

const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));

function hover(b: Boss, sway: number, h: BossHost): void {
  b.x = h.W / 2 + Math.sin(b.t * sway) * (h.W / 2 - 74);
  b.y = 92 + Math.sin(b.t * 1.7) * 8;
}

function fan(b: Boss, h: BossHost, count: number, spread: number, speed: number, r = 5): void {
  // arahkan ke pemain, lalu sebar simetris
  const sy = b.y + b.r * 0.7;
  const base = Math.atan2(h.player.x - b.x, h.player.y - sy);
  for (let i = 0; i < count; i++) {
    const o = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
    h.bullet(b.x, sy, base + o, speed, r);
  }
  h.shot();
}

function ring(b: Boss, h: BossHost, n: number, speed: number): void {
  b.ringTurn += 0.35;
  for (let i = 0; i < n; i++) h.bullet(b.x, b.y + 20, (i / n) * Math.PI * 2 + b.ringTurn, speed, 4.5);
  h.shot();
}

// Kolom cahaya / hantaman vertikal: tanda dulu, lalu aktif sebentar.
function column(b: Boss, h: BossHost, x: number, w: number, warn: number, life: number, color: string): void {
  const top = b.y + b.r;
  b.strikes.push({ kind: "col", x: clamp(x, w / 2, h.W - w / 2) - w / 2, y: top, w, h: h.H - top, vx: 0, warn, life, color });
}

// Tentakel yang menyapu dari samping pada satu jalur (ketinggian y).
function sweep(b: Boss, h: BossHost, fromLeft: boolean, y: number, speed: number, color: string, dark?: string): void {
  const w = 170;
  b.strikes.push({
    kind: "bar",
    x: fromLeft ? -w : h.W,
    y,
    w,
    h: 26,
    vx: fromLeft ? speed : -speed,
    warn: 0.9,
    life: (h.W + w) / speed,
    color,
    dark,
  });
}

// ---------- Map 1: Laut Dalam ----------
const uburRaja: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.3 : b.phase === 2 ? 1 : 0.8, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.minionCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, b.phase === 1 ? 3 : 5, b.phase === 1 ? 0.44 : 0.9, 170 + b.phase * 15);
      b.fireCd = [1.6, 1.3, 1.1][b.phase - 1];
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      ring(b, h, b.phase === 2 ? 12 : 16, 115);
      b.ringCd = b.phase === 2 ? 3.6 : 2.8;
    }
    if (b.phase === 3 && b.minionCd <= 0) {
      h.minion(1, b.x - 50, b.y + 30);
      h.minion(1, b.x + 50, b.y + 30);
      b.minionCd = 6;
    }
  },
};

const lampuMaut: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1 : 0.7, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt; // jeda kolom cahaya
    b.minionCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 1, 0, 215 + b.phase * 15, 5.5);
      b.fireCd = [1.5, 1.3, 1.1][b.phase - 1];
    }
    if (b.dashCd <= 0) {
      h.warn();
      for (let i = 0; i < b.phase; i++) {
        const off = (i - (b.phase - 1) / 2) * 96;
        column(b, h, h.player.x + off, 44, 0.9, 0.4, "#fde047");
      }
      b.dashCd = [4.4, 3.8, 3.4][b.phase - 1];
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      ring(b, h, b.phase === 2 ? 12 : 16, 120);
      b.ringCd = b.phase === 2 ? 3.8 : 3;
    }
    if (b.phase === 3 && b.minionCd <= 0) {
      h.minion(4, b.x - 50, b.y + 30);
      h.minion(4, b.x + 50, b.y + 30);
      b.minionCd = 6;
    }
  },
};

const kraken: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 0.9 : 0.6, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt; // jeda tentakel menyapu
    b.minionCd -= dt;
    // Fase 1: peluru lurus, tiga jalur
    if (b.fireCd <= 0) {
      for (const dx of [-34, 0, 34]) h.bullet(b.x + dx, b.y + b.r * 0.7, 0, 175 + b.phase * 10, 5);
      h.shot();
      b.fireCd = [1.3, 1.5, 1.7][b.phase - 1];
    }
    // tentakel menyapu kiri-kanan bergantian (kadang dua sisi di fase 3)
    if (b.dashCd <= 0) {
      h.warn();
      const y = 270 + h.rand() * 150;
      b.aux = b.aux ? 0 : 1;
      sweep(b, h, b.aux === 1, y, 210 + b.phase * 15, "#a855f7");
      if (b.phase === 3) sweep(b, h, b.aux !== 1, clamp(y + (h.rand() < 0.5 ? -80 : 80), 250, 440), 235, "#a855f7");
      b.dashCd = b.phase === 1 ? 4.6 : b.phase === 2 ? 5 : 5.6;
    }
    // Fase 2: semburan tinta menyebar (kipas)
    if (b.phase >= 2 && b.ringCd <= 0) {
      fan(b, h, 9, 1.6, 150, 5.5);
      b.ringCd = b.phase === 2 ? 2.2 : 2.8;
    }
    // Fase 3: tentakel menghantam dari atas + memanggil teri
    if (b.phase === 3) {
      if (b.aux2 <= 0) {
        h.warn();
        column(b, h, h.player.x, 58, 0.9, 0.3, "#c084fc");
        b.aux2 = 3.6;
      }
      b.aux2 -= dt;
      if (b.minionCd <= 0) {
        for (const dx of [-60, 0, 60]) h.minion(0, b.x + dx, b.y + 36);
        b.minionCd = 6;
      }
    }
  },
};

// Dinding peluru selebar layar dengan celah selebar gapCols kolom.
function wall(h: BossHost, y: number, speed: number, cols = 10, gapCols = 2): void {
  const gap = 1 + Math.floor(h.rand() * (cols - gapCols - 1));
  for (let i = 0; i < cols; i++) {
    if (i >= gap && i < gap + gapCols) continue;
    h.bullet(16 + i * ((h.W - 32) / (cols - 1)), y, 0, speed, 5);
  }
  h.shot();
}

// Baris peluru jatuh berjarak sama (celah antar peluru cukup untuk lewat).
function row(h: BossHost, y: number, speed: number, n: number, shift: number): void {
  const step = (h.W - 20) / n;
  for (let i = 0; i < n; i++) h.bullet(10 + shift * step + i * step, y, 0, speed, 5);
  h.shot();
}

// Sinar yang menyapu melintang layar dari satu sisi.
function beam(b: Boss, h: BossHost, fromLeft: boolean, w: number, speed: number, color: string, effect?: "slow"): void {
  const top = b.y + b.r;
  b.strikes.push({
    kind: "col",
    x: fromLeft ? -w : h.W,
    y: top,
    w,
    h: h.H - top,
    vx: fromLeft ? speed : -speed,
    warn: 1,
    life: (h.W + w) / speed,
    color,
    effect,
  });
}

// ---------- Map 2: Terumbu ----------
const kepitingKarang: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.1 : 0.75, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt; // jeda capit menyapu
    b.minionCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.5, 170 + b.phase * 12);
      b.fireCd = [1.5, 1.3, 1.1][b.phase - 1];
    }
    if (b.dashCd <= 0) {
      h.warn();
      b.aux = b.aux ? 0 : 1;
      const y = 290 + h.rand() * 130;
      sweep(b, h, b.aux === 1, y, 200 + b.phase * 15, "#ff6b8b", "#7a2440");
      if (b.phase === 3) sweep(b, h, b.aux !== 1, clamp(y + 90, 270, 450), 230, "#ff6b8b", "#7a2440");
      b.dashCd = b.phase === 1 ? 5 : 4.6;
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      ring(b, h, 12, 112);
      b.ringCd = b.phase === 2 ? 3.8 : 3;
    }
    if (b.phase === 3 && b.minionCd <= 0) {
      h.minion(0, b.x - 50, b.y + 30);
      h.minion(0, b.x + 50, b.y + 30);
      b.minionCd = 6;
    }
  },
};

const ikanSinga: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.2 : 0.8, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt; // jeda sengatan racun
    b.minionCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, b.phase === 1 ? 5 : 7, 1.1, 150 + b.phase * 12, 4.5); // duri menyebar
      b.fireCd = [1.7, 1.4, 1.2][b.phase - 1];
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      ring(b, h, 14, 110); // putaran duri berputar tiap tembakan
      b.ringCd = b.phase === 2 ? 3 : 2.4;
    }
    if (b.phase === 3 && b.dashCd <= 0) {
      h.warn();
      column(b, h, h.player.x, 44, 0.9, 0.35, "#ff9a3c");
      b.dashCd = 4;
    }
    if (b.phase === 3 && b.minionCd <= 0) {
      h.minion(4, b.x - 50, b.y + 30);
      h.minion(4, b.x + 50, b.y + 30);
      b.minionCd = 6.5;
    }
  },
};

const guardianReef: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 0.7 : 0.55, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    b.minionCd -= dt;
    // Fase 1: lempar spora membidik
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.55, 150 + b.phase * 8, 7);
      b.fireCd = [1.5, 1.8, 2.1][b.phase - 1];
    }
    // Fase 2: dinding karang turun, ada celah
    if (b.phase === 2 && b.dashCd <= 0) {
      wall(h, b.y + b.r, 120, 10, 2);
      b.dashCd = 3.4;
    }
    // Fase 3: inti terbuka, ledakan cincin spora (dua lapis berselang)
    if (b.phase === 3) {
      if (b.ringCd <= 0) {
        ring(b, h, 16, 105);
        b.aux = 0.55;
        b.ringCd = 3;
      }
      if (b.aux > 0) {
        b.aux -= dt;
        if (b.aux <= 0) {
          b.ringTurn += 0.2;
          ring(b, h, 16, 88);
        }
      }
      if (b.dashCd <= 0) {
        wall(h, b.y + b.r, 115, 10, 3);
        b.dashCd = 5.4;
      }
      if (b.minionCd <= 0) {
        h.minion(1, b.x - 50, b.y + 30);
        h.minion(1, b.x + 50, b.y + 30);
        b.minionCd = 7;
      }
    }
  },
};

// ---------- Map 3: Samudra Es ----------
const narwhalTombak: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.3 : 0.9, h);
    b.fireCd -= dt;
    b.dashCd -= dt; // jeda sapuan tombak
    b.ringCd -= dt;
    if (b.fireCd <= 0) {
      // tombak es: dua peluru cepat menyilang ke arah kapal
      fan(b, h, 2, 0.16, 245, 5);
      if (b.phase >= 2) fan(b, h, 3, 0.7, 190, 5);
      b.fireCd = [1.5, 1.4, 1.2][b.phase - 1];
    }
    if (b.phase >= 2 && b.dashCd <= 0) {
      h.warn();
      b.aux = b.aux ? 0 : 1;
      const y = 280 + h.rand() * 140;
      sweep(b, h, b.aux === 1, y, 240, "#7fd4ff", "#1f4e79");
      if (b.phase === 3) sweep(b, h, b.aux !== 1, clamp(y + 85, 270, 450), 260, "#7fd4ff", "#1f4e79");
      b.dashCd = b.phase === 2 ? 5 : 4.2;
    }
    if (b.phase === 3 && b.ringCd <= 0) {
      ring(b, h, 12, 120);
      b.ringCd = 3.2;
    }
  },
};

const kristalHidup: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.2 : 0.7, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.4, 170, 5);
      b.fireCd = [1.8, 1.5, 1.3][b.phase - 1];
    }
    // pecahan kristal: cincin, lalu pecah lagi sesaat kemudian
    if (b.ringCd <= 0) {
      ring(b, h, b.phase === 1 ? 10 : 14, 110);
      b.aux = 0.6;
      b.ringCd = [4, 3.4, 3][b.phase - 1];
    }
    if (b.aux > 0) {
      b.aux -= dt;
      if (b.aux <= 0 && b.phase >= 2) {
        b.ringTurn += 0.25;
        ring(b, h, 10, 90);
      }
    }
    // fase 3: hujan pecahan acak dari atas
    if (b.phase === 3 && b.dashCd <= 0) {
      for (let i = 0; i < 2; i++) h.bullet(20 + h.rand() * (h.W - 40), -8, 0, 150 + h.rand() * 50, 4.5);
      b.dashCd = 0.45;
    }
  },
};

const leviathanBeku: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 0.75 : 0.55, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    b.minionCd -= dt;
    // Fase 1: pecahan es jatuh berbaris (baris selang-seling)
    if (b.fireCd <= 0) {
      b.aux = b.aux ? 0 : 1;
      if (b.phase === 1) row(h, b.y + b.r, 150, 8, b.aux * 0.5);
      else fan(b, h, 3, 0.5, 165, 5);
      b.fireCd = b.phase === 1 ? 2.1 : 2;
    }
    // Fase 2: sinar beku menyapu, kapal melambat (tidak melukai)
    if (b.phase >= 2 && b.ringCd <= 0) {
      h.warn();
      beam(b, h, h.rand() < 0.5, 54, 105, "#7fd4ff", "slow");
      b.ringCd = b.phase === 2 ? 5 : 6.5;
    }
    // Fase 3: badai es: pecahan acak + dinding es
    if (b.phase === 3) {
      if (b.dashCd <= 0) {
        for (let i = 0; i < 2; i++) h.bullet(20 + h.rand() * (h.W - 40), -8, 0, 150 + h.rand() * 60, 4.5);
        b.dashCd = 0.4;
      }
      if (b.minionCd <= 0) {
        wall(h, b.y + b.r, 118, 10, 2);
        b.minionCd = 4.6;
      }
    }
  },
};

// Meriam dari tepi layar, membidik kapal.
function cannon(h: BossHost, y: number, left: boolean, speed: number): void {
  const x = left ? -8 : h.W + 8;
  h.bullet(x, y, Math.atan2(h.player.x - x, h.player.y - y), speed, 5.5);
  h.shot();
}

// Jangkar berayun dari bos (pivot ikut bos, lihat followSwing).
function swing(b: Boss, h: BossHost, len: number, amp: number, speed: number, life: number): void {
  b.strikes.push({
    kind: "swing",
    x: b.x,
    y: b.y + b.r * 0.6,
    w: len,
    h: 10,
    vx: 0,
    warn: 0.8,
    life,
    color: "#cbd5e1",
    dark: "#3a2614",
    a: 0,
    av: speed,
    amp,
  });
}

function followSwing(b: Boss): void {
  for (const s of b.strikes) {
    if (s.kind === "swing") {
      s.x = b.x;
      s.y = b.y + b.r * 0.6;
    }
  }
}

// Kolom yang mengikuti kapal lalu menyala (sinar pelacak).
function tracker(b: Boss, h: BossHost, x: number, w: number, color: string, warn = 1.1): void {
  const top = b.y + b.r;
  b.strikes.push({ kind: "col", x: clamp(x - w / 2, 0, h.W - w), y: top, w, h: h.H - top, vx: 0, warn, life: 0.4, color, track: true });
}

// Napas api yang melebar: dipakai lewat b.aux (sisa waktu) dan b.aux2 (jeda tembak).
const BREATH_T = 1.3;
function startBreath(b: Boss): void {
  b.aux = BREATH_T;
  b.aux2 = 0;
}
function breath(b: Boss, h: BossHost, dt: number): void {
  if (b.aux <= 0) return;
  b.aux -= dt;
  b.aux2 -= dt;
  if (b.aux2 > 0) return;
  b.aux2 = 0.12;
  const spread = 0.1 + (1 - b.aux / BREATH_T) * 0.55;
  for (const o of [-spread, 0, spread]) h.bullet(b.x, b.y + b.r * 0.6, o, 175, 5);
}

// Bola api / pecahan jatuh dari atas di titik acak.
function rain(h: BossHost, n: number, speed: number, r = 6): void {
  for (let i = 0; i < n; i++) h.bullet(20 + h.rand() * (h.W - 40), -8, 0, speed + h.rand() * 40, r);
  h.shot();
}

// ---------- Map 4: Kapal Karam ----------
const hantuJangkar: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.1 : 0.7, h);
    followSwing(b);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt; // jeda ayunan jangkar
    b.minionCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.5, 175 + b.phase * 12);
      b.fireCd = [1.5, 1.3, 1.1][b.phase - 1];
    }
    if (b.phase >= 2 && b.dashCd <= 0 && !b.strikes.some((s) => s.kind === "swing")) {
      h.warn();
      swing(b, h, 250, 0.95, 2.1, 3.6);
      b.dashCd = b.phase === 2 ? 7 : 6;
    }
    if (b.phase === 3 && b.ringCd <= 0) {
      ring(b, h, 12, 112);
      b.ringCd = 3.4;
    }
    if (b.phase === 3 && b.minionCd <= 0) {
      h.minion(0, b.x - 50, b.y + 30);
      h.minion(0, b.x + 50, b.y + 30);
      b.minionCd = 6;
    }
  },
};

const guritaMeriam: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.1 : 0.75, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt; // jeda tembakan meriam samping
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.45, 170 + b.phase * 12);
      b.fireCd = [1.6, 1.4, 1.2][b.phase - 1];
    }
    if (b.dashCd <= 0) {
      cannon(h, 150 + h.rand() * 150, h.rand() < 0.5, 205);
      if (b.phase >= 2) cannon(h, 150 + h.rand() * 150, h.rand() < 0.5, 205);
      b.dashCd = [1.3, 1.1, 0.85][b.phase - 1];
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      ring(b, h, b.phase === 2 ? 12 : 16, 112);
      b.ringCd = b.phase === 2 ? 3.8 : 3;
    }
  },
};

const kaptenKaram: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 0.8 : 0.6, h);
    followSwing(b);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    b.minionCd -= dt;
    // Fase 1: tembakan meriam dari samping
    if (b.fireCd <= 0) {
      cannon(h, 140 + h.rand() * 170, b.aux === 0, 210);
      b.aux = b.aux ? 0 : 1;
      if (b.phase >= 2) fan(b, h, 3, 0.5, 170, 5);
      b.fireCd = [1.0, 1.5, 0.7][b.phase - 1];
    }
    // Fase 2: kapal hantu menyerudug dari sisi
    if (b.phase === 2 && b.dashCd <= 0) {
      h.warn();
      sweep(b, h, h.rand() < 0.5, 280 + h.rand() * 140, 230, "#9be7c4", "#1d4a3a");
      b.dashCd = 4.2;
    }
    // Fase 3: hujan meriam dua sisi + jangkar berayun
    if (b.phase === 3) {
      if (b.ringCd <= 0) {
        cannon(h, 150 + h.rand() * 150, true, 215);
        cannon(h, 150 + h.rand() * 150, false, 215);
        b.ringCd = 1.1;
      }
      if (b.dashCd <= 0 && !b.strikes.some((s) => s.kind === "swing")) {
        h.warn();
        swing(b, h, 270, 1, 2.2, 4);
        b.dashCd = 7;
      }
      if (b.minionCd <= 0) {
        h.minion(4, b.x - 50, b.y + 30);
        h.minion(4, b.x + 50, b.y + 30);
        b.minionCd = 7;
      }
    }
  },
};

// ---------- Map 5: Palung Magma ----------
const kepitingLava: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.1 : 0.75, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.5, 175 + b.phase * 12);
      b.fireCd = [1.5, 1.3, 1.1][b.phase - 1];
    }
    if (b.dashCd <= 0) {
      h.warn();
      b.aux = b.aux ? 0 : 1;
      const y = 290 + h.rand() * 130;
      sweep(b, h, b.aux === 1, y, 215 + b.phase * 15, "#ff7a2f", "#5a1a0a");
      if (b.phase === 3) sweep(b, h, b.aux !== 1, clamp(y + 90, 270, 450), 240, "#ff7a2f", "#5a1a0a");
      b.dashCd = b.phase === 1 ? 5 : 4.4;
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      rain(h, b.phase === 2 ? 3 : 5, 150, 5.5); // percikan lava
      b.ringCd = 2.8;
    }
  },
};

const ularApi: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.3 : 0.9, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    breath(b, h, dt);
    if (b.fireCd <= 0) {
      fan(b, h, b.phase === 1 ? 3 : 5, 0.8, 175 + b.phase * 10);
      b.fireCd = [1.6, 1.4, 1.2][b.phase - 1];
    }
    if (b.dashCd <= 0 && b.aux <= 0) {
      startBreath(b);
      b.dashCd = [4.6, 4.2, 3.8][b.phase - 1];
    }
    if (b.phase === 3 && b.ringCd <= 0) {
      h.warn();
      column(b, h, h.player.x, 44, 0.9, 0.35, "#ff7a2f");
      b.ringCd = 4;
    }
  },
};

const nagaMagma: BossScript = {
  update(b, dt, h) {
    // Fase 3: menyambar lurus lalu menyembur
    if (b.phase === 3 && b.mode !== 0) {
      if (b.mode === 1) {
        b.tx = clamp(h.player.x, 50, h.W - 50);
        b.x += clamp(b.tx - b.x, -240 * dt, 240 * dt);
        b.modeT -= dt;
        if (b.modeT <= 0) b.mode = 2;
      } else if (b.mode === 2) {
        b.y += 520 * dt;
        b.x += clamp(b.tx - b.x, -120 * dt, 120 * dt);
        if (b.y >= 380) {
          b.mode = 3;
          h.shake(0.25);
        }
      } else {
        b.y -= 240 * dt;
        if (b.y <= 92) {
          b.y = 92;
          b.mode = 0;
          b.dashCd = 5;
          startBreath(b);
        }
      }
      return;
    }
    hover(b, b.phase === 3 ? 0.9 : 0.55, h);
    b.fireCd -= dt;
    b.ringCd -= dt;
    b.dashCd -= dt;
    breath(b, h, dt);
    // Fase 1: semburan api melebar ke bawah
    if (b.phase === 1 && b.dashCd <= 0 && b.aux <= 0) {
      startBreath(b);
      b.dashCd = 3.8;
    }
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.5, 175 + b.phase * 8, 5.5);
      b.fireCd = [1.8, 1.6, 1.6][b.phase - 1];
    }
    // Fase 2: letusan, bola api jatuh dari atas
    if (b.phase === 2 && b.ringCd <= 0) {
      rain(h, 5, 165, 7);
      b.ringCd = 1.7;
    }
    if (b.phase === 3 && b.dashCd <= 0 && b.aux <= 0) {
      b.mode = 1;
      b.modeT = 0.8;
      h.warn();
    }
  },
};

// ---------- Map 6: Palung Gelap ----------
const ikanLentera: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1.1 : 0.75, h);
    b.fireCd -= dt;
    b.dashCd -= dt;
    b.ringCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 3, 0.45, 175 + b.phase * 12);
      b.fireCd = [1.6, 1.4, 1.2][b.phase - 1];
    }
    if (b.dashCd <= 0) {
      h.warn();
      tracker(b, h, h.player.x, 44, "#5dffd8");
      if (b.phase === 3) tracker(b, h, h.player.x + (h.rand() < 0.5 ? -100 : 100), 44, "#5dffd8", 1.3);
      b.dashCd = [4.4, 3.8, 3.6][b.phase - 1];
    }
    if (b.phase >= 2 && b.ringCd <= 0) {
      ring(b, h, 12, 112);
      b.ringCd = b.phase === 2 ? 3.8 : 3;
    }
  },
};

// Peluru berputar spiral (dua lengan). b.aux = sudut, b.aux2 = jeda tembak.
function spiral(b: Boss, h: BossHost, dt: number, rate: number, speed: number): void {
  b.aux2 -= dt;
  if (b.aux2 > 0) return;
  b.aux2 = rate;
  b.aux += 0.52;
  h.bullet(b.x, b.y + 20, b.aux, speed, 4.5);
  h.bullet(b.x, b.y + 20, b.aux + Math.PI, speed, 4.5);
}

const mataDalam: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 1 : 0.65, h);
    b.fireCd -= dt;
    b.dashCd -= dt;
    b.ringCd -= dt;
    if (b.fireCd <= 0) {
      fan(b, h, 1, 0, 240, 5.5);
      b.fireCd = [1.2, 1, 0.9][b.phase - 1];
    }
    if (b.dashCd <= 0) {
      h.warn();
      tracker(b, h, h.player.x, 48, "#b565f2", 1.2);
      b.dashCd = [5, 4.4, 4][b.phase - 1];
    }
    if (b.phase >= 2) spiral(b, h, dt, b.phase === 2 ? 0.28 : 0.2, 105);
    if (b.phase === 3 && b.ringCd <= 0) {
      ring(b, h, 12, 115);
      b.ringCd = 3.4;
    }
  },
};

const pemakanCahaya: BossScript = {
  update(b, dt, h) {
    hover(b, b.phase === 3 ? 0.35 : 0.55, h);
    b.fireCd -= dt;
    b.dashCd -= dt;
    b.ringCd -= dt;
    b.minionCd -= dt;
    // Fase 1: sinar pelacak dari lentera
    if (b.phase === 1 || b.phase === 2) {
      if (b.dashCd <= 0) {
        h.warn();
        tracker(b, h, h.player.x, 46, "#fde047");
        if (b.phase === 2) tracker(b, h, h.player.x + (h.rand() < 0.5 ? -105 : 105), 46, "#fde047", 1.3);
        b.dashCd = b.phase === 1 ? 4.2 : 4.6;
      }
      if (b.fireCd <= 0) {
        fan(b, h, 3, 0.5, 175, 5);
        b.fireCd = b.phase === 1 ? 1.5 : 1.7;
      }
    }
    // Fase 2: layar gelap (digambar di main.ts) + cincin
    if (b.phase === 2 && b.ringCd <= 0) {
      ring(b, h, 12, 112);
      b.ringCd = 3.4;
    }
    // Fase 3: mulut menyedot, peluru berputar spiral
    if (b.phase === 3) {
      h.pull(b.x, b.y + b.r, 55, dt);
      spiral(b, h, dt, 0.16, 110);
      if (b.fireCd <= 0) {
        fan(b, h, 5, 1, 165, 5);
        b.fireCd = 2.2;
      }
      if (b.minionCd <= 0) {
        h.minion(1, b.x - 50, b.y + 30);
        h.minion(1, b.x + 50, b.y + 30);
        b.minionCd = 7;
      }
    }
  },
};

export const BOSS_SCRIPTS: Record<string, BossScript> = {
  ubur_raja: uburRaja,
  kepiting_karang: kepitingKarang,
  ikan_singa: ikanSinga,
  guardian_reef: guardianReef,
  narwhal_tombak: narwhalTombak,
  kristal_hidup: kristalHidup,
  leviathan_beku: leviathanBeku,
  hantu_jangkar: hantuJangkar,
  gurita_meriam: guritaMeriam,
  kapten_karam: kaptenKaram,
  kepiting_lava: kepitingLava,
  ular_api: ularApi,
  naga_magma: nagaMagma,
  ikan_lentera: ikanLentera,
  mata_dalam: mataDalam,
  pemakan_cahaya: pemakanCahaya,
  lampu_maut: lampuMaut,
  kraken,
};

// ---------- Rintangan milik bos ----------
// false = hapus
export function stepStrike(s: Strike, dt: number, W: number, px = 0): boolean {
  if (s.warn > 0) {
    s.warn -= dt;
    // kolom pelacak mengikuti kapal, lalu terkunci sebentar sebelum menyala
    if (s.track && s.warn > 0.3) s.x = clamp(px - s.w / 2, 0, W - s.w);
    return true;
  }
  if (s.kind === "swing") {
    s.a = (s.a ?? 0) + (s.av ?? 0) * dt;
    s.life -= dt;
    return s.life > 0;
  }
  s.x += s.vx * dt;
  s.life -= dt;
  if (s.kind === "bar") return s.life > 0 && s.x + s.w > -10 && s.x < W + 10;
  return s.life > 0;
}

export function strikeActive(s: Strike): boolean {
  return s.warn <= 0;
}

function swingEnd(s: Strike): [number, number] {
  const th = (s.amp ?? 0) * Math.sin(s.a ?? 0);
  return [s.x + Math.sin(th) * s.w, s.y + Math.cos(th) * s.w];
}

export function strikeHits(s: Strike, cx: number, cy: number, r: number): boolean {
  if (s.kind === "swing") {
    const [ex, ey] = swingEnd(s);
    const vx = ex - s.x;
    const vy = ey - s.y;
    const t = clamp(((cx - s.x) * vx + (cy - s.y) * vy) / (vx * vx + vy * vy || 1), 0, 1);
    const dx = cx - (s.x + vx * t);
    const dy = cy - (s.y + vy * t);
    if (dx * dx + dy * dy <= (r + s.h / 2) ** 2) return true;
    const hx = cx - ex;
    const hy = cy - ey;
    return hx * hx + hy * hy <= (r + 13) ** 2; // kepala jangkar
  }
  const nx = Math.max(s.x, Math.min(cx, s.x + s.w));
  const ny = Math.max(s.y, Math.min(cy, s.y + s.h));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy <= r * r;
}

export function drawStrikes(c: Ctx, list: Strike[], t: number, W: number): void {
  for (const s of list) {
    if (s.kind === "swing") {
      const [ex, ey] = swingEnd(s);
      if (s.warn > 0) c.globalAlpha = 0.25 + 0.25 * Math.sin(t * 28);
      // rantai dari kotak-kotak, kepala jangkar kotak besar
      c.fillStyle = s.dark ?? "#3a2614";
      const steps = Math.ceil(s.w / 6);
      for (let i = 0; i <= steps; i++) {
        const k = i / steps;
        c.fillRect(Math.round((s.x + (ex - s.x) * k - s.h / 2) / 2) * 2, Math.round((s.y + (ey - s.y) * k - s.h / 2) / 2) * 2, s.h, s.h);
      }
      const hx = Math.round((ex - 13) / 2) * 2;
      const hy = Math.round((ey - 13) / 2) * 2;
      c.fillStyle = s.color;
      c.fillRect(hx, hy, 26, 26);
      c.fillStyle = "#1e293b";
      c.fillRect(hx + 8, hy + 8, 10, 10);
      c.globalAlpha = 1;
      continue;
    }
    if (s.warn > 0) {
      // jalur peringatan berkedip
      const a = 0.14 + 0.16 * (0.5 + 0.5 * Math.sin(t * 28));
      c.fillStyle = s.color;
      c.globalAlpha = a;
      if (s.kind === "bar") c.fillRect(0, s.y, W, s.h);
      else c.fillRect(s.x, s.y, s.w, s.h);
      c.globalAlpha = 0.8;
      if (s.kind === "bar") {
        const left = s.vx > 0;
        c.fillRect(left ? 0 : W - 14, s.y, 14, s.h);
      } else {
        c.fillRect(s.x, s.y, 3, s.h);
        c.fillRect(s.x + s.w - 3, s.y, 3, s.h);
      }
      c.globalAlpha = 1;
      continue;
    }
    if (s.kind === "col") {
      c.fillStyle = s.color;
      c.globalAlpha = 0.55;
      c.fillRect(s.x - 4, s.y, s.w + 8, s.h);
      c.globalAlpha = 1;
      c.fillRect(s.x, s.y, s.w, s.h);
      c.fillStyle = "#ffffff";
      c.fillRect(s.x + s.w * 0.35, s.y, s.w * 0.3, s.h);
    } else {
      // tentakel: badan, lalu bintik pengisap
      c.fillStyle = s.dark ?? "#5b21b6";
      c.fillRect(s.x, s.y, s.w, s.h);
      c.fillStyle = s.color;
      c.fillRect(s.x, s.y, s.w, 6);
      c.fillStyle = "#fbcfe8";
      for (let i = 10; i < s.w - 6; i += 18) c.fillRect(s.x + i, s.y + 14, 6, 6);
      c.fillStyle = "#3b0764";
      c.fillRect(s.vx > 0 ? s.x + s.w - 12 : s.x, s.y + 4, 12, s.h - 8);
    }
  }
}
