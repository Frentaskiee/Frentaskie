// Isi menu beranda + pemandangan retro laut.
// Menu dibuat dari daftar MENU_ITEMS, jadi menambah fitur baru (misi, toko,
// galeri, dll) cukup menambah satu objek di sini.

import { drawShip } from "./ships.js";
import type { MenuView } from "./types.js";

// ---------- Pixel art dari teks ----------
const PAL: Record<string, string> = {
  k: "#04101c",
  y: "#ffd23f",
  Y: "#e89a1d",
  w: "#e9fff6",
  c: "#1ec2b5",
  C: "#12557d",
  b: "#7fd4ff",
  r: "#ff6b5b",
  R: "#b8344a",
  g: "#4be08a",
  G: "#1f9a62",
  o: "#ff9a3c",
  p: "#b565f2",
  s: "#f5cf8f",
  S: "#c99a5b",
};

function bitmap(rows: string[], color: (ch: string) => string | null, px: number, cls = ""): string {
  const w = Math.max(...rows.map((r) => r.length));
  let rects = "";
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const fill = color(row[x]);
      if (!fill) {
        x++;
        continue;
      }
      let e = x;
      while (e < row.length && row[e] === row[x]) e++;
      rects += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="${fill}"/>`;
      x = e;
    }
  });
  return `<svg class="${cls}" viewBox="0 0 ${w} ${rows.length}" width="${w * px}" height="${rows.length * px}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

const sprite = (rows: string[], px: number, cls = ""): string => bitmap(rows, (ch) => PAL[ch] ?? null, px, cls);
const icon = (rows: string[], px = 3): string => bitmap(rows, (ch) => (ch === "#" ? "currentColor" : null), px, "shrink-0");

// ---------- Ikon (8x8) ----------
export const ICONS = {
  play: icon(["#.......", "###.....", "#####...", "#######.", "#######.", "#####...", "###.....", "#......."]),
  ship: icon(["...##...", "...##...", ".######.", "########", "#.#.#.##", "########", ".######.", "#......#"]),
  level: icon(["......##", "......##", "...#..##", "...#.###", ".#.#.###", ".#.#####", "########", "########"]),
  map: icon(["..####..", ".######.", ".##..##.", ".##..##.", ".######.", "..####..", "...##...", "....#..."]),
  trophy: icon(["########", "#.####.#", "#.####.#", ".#.##.#.", "..####..", "...##...", "...##...", "..####.."]),
  gear: icon(["..#..#..", ".######.", "###..###", "#......#", "#......#", "###..###", ".######.", "..#..#.."]),
  sound: icon(["....#.....", "...##...#.", "..###....#", "####..#..#", "####..#..#", "####..#..#", "..###....#", "...##...#.", "....#....."], 2),
  mute: icon(["....#.....", "...##.....", "..###..#.#", "####...#..", "####..#.#.", "####......", "..###.....", "...##.....", "....#....."], 2),
  lock: icon(["..####..", ".#....#.", ".#....#.", "########", "########", "###..###", "###..###", "########"]),
  clock: icon([".######.", "#......#", "#..#...#", "#..#...#", "#..###.#", "#......#", ".######.", "........"]),
  back: icon(["...#....", "..##....", ".#######", "########", ".#######", "..##....", "...#....", "........"]),
  heart: bitmap([".##..##.", "########", "########", "########", ".######.", "..####..", "...##..."], (c) => (c === "#" ? "currentColor" : null), 2, "shrink-0"),
  pause: icon([".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", "........"]),
};

// ---------- Beranda ----------
export interface MenuState {
  ship: string;
  shipId: string;
  shipRole: string;
  map: string;
  mapTag: string;
  mapSea: [string, string, string];
  level: number;
  levelName: string;
  best: number;
  sound: boolean;
}

// Kartu pilihan di atas tombol MULAI. Tiap kartu membuka layar pilihannya.
export function renderPicks(root: HTMLElement, s: MenuState): void {
  const card = (go: string, tag: string, visual: string, name: string, sub: string): string =>
    `<button type="button" data-go="${go}" class="pixel-btn flex min-w-0 flex-col items-center gap-1 bg-deep px-1 py-2 text-foam">` +
    `<span class="font-pixel text-[6px] text-lagoon">${tag}</span>` +
    `<span class="grid h-9 place-items-center">${visual}</span>` +
    `<span class="w-full truncate font-pixel text-[7px] leading-tight text-sun">${name}</span>` +
    `<span class="w-full truncate font-body text-[10px] leading-none text-foam/70">${sub}</span></button>`;
  const sea = `linear-gradient(${s.mapSea[0]},${s.mapSea[1]},${s.mapSea[2]})`;
  root.innerHTML =
    card("maps", "MAP", `<i class="block h-7 w-12 border-2 border-ink" style="background:${sea}"></i>`, s.map, s.mapTag) +
    card("ships", "KAPAL", `<img src="${shipPortrait(s.shipId)}" alt="" class="h-9 w-9 object-contain">`, s.ship, s.shipRole) +
    card("levels", "LEVEL", `<b class="font-pixel text-[16px] text-sun">${String(s.level).padStart(2, "0")}</b>`, `LV ${String(s.level).padStart(2, "0")}`, s.levelName);
}

// Menu kecil di bawah MULAI. Tambah fitur baru = tambah satu objek di sini.
export interface MenuItem {
  id: string;
  label: string;
  icon: string;
  go?: MenuView; // buka layar menu lain
  act?: "sound"; // aksi langsung
  soon?: boolean; // belum tersedia (tampil terkunci)
  accent: string; // class warna latar tombol
}

export const MENU_ITEMS: MenuItem[] = [
  { id: "scores", label: "SKOR", icon: ICONS.trophy, go: "scores", accent: "bg-coral text-ink" },
  { id: "sound", label: "SUARA", icon: ICONS.sound, act: "sound", accent: "bg-orchid text-ink" },
  { id: "settings", label: "SETELAN", icon: ICONS.gear, go: "settings", accent: "bg-sand text-ink" },
  { id: "missions", label: "MISI", icon: ICONS.lock, soon: true, accent: "bg-deep text-foam" },
  { id: "shop", label: "TOKO", icon: ICONS.lock, soon: true, accent: "bg-deep text-foam" },
];

export function renderMenuGrid(root: HTMLElement, s: MenuState): void {
  let h = "";
  for (const it of MENU_ITEMS) {
    const ic = it.id === "sound" && !s.sound ? ICONS.mute : it.icon;
    const attrs = it.soon ? "disabled" : it.go ? `data-go="${it.go}"` : `data-act="${it.act}"`;
    h +=
      `<button type="button" ${attrs} aria-label="${it.label}" class="pixel-btn flex min-w-0 flex-col items-center justify-center gap-1.5 px-0.5 py-2 ${it.accent}">` +
      `${ic}<span class="font-pixel text-[6px] leading-none">${it.label}</span></button>`;
  }
  root.innerHTML = h;
}

// Gambar kapal pilihan untuk beranda: dilukis sekali per kapal, lalu dipakai ulang.
const portraits = new Map<string, string>();
export function shipPortrait(id: string): string {
  const hit = portraits.get(id);
  if (hit) return hit;
  const size = 120;
  const scale = 2;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size * scale;
  const c = cv.getContext("2d");
  if (!c) return "";
  c.scale(scale, scale);
  drawShip(c, id, size / 2, size / 2 + 4, 0, 1, false);
  const url = cv.toDataURL();
  portraits.set(id, url);
  return url;
}

// ---------- Pemandangan beranda ----------
const FISH = ["...ooo....", ".oooooo..o", "ooowkoooooo", ".oooooo..o", "...ooo...."];
const FISH2 = ["...ppp....", ".pppppp..p", "pppwkppppp", ".pppppp..p", "...ppp...."];
const CRAB = ["r..........r", "rr..rrrr..rr", ".r.rrrrrr.r.", "..rkrrrrkr..", "..rrrrrrrr..", ".r.r.rr.r.r.", "r..r....r..r"];
const CORAL = [
  "..r.....r...",
  "..r.....r...",
  "r.r..r..r.r.",
  "rrr..r..rrr.",
  ".rr.rrr.rr..",
  "..rrrrrrr...",
  "...rrrrr....",
  "....rrr.....",
  "....rrr.....",
  "....rRr.....",
];
const KELP = ["g.", ".g", "g.", "Gg", "g.", ".g", "g.", "Gg", "g.", ".g", "g.", "Gg", "g.", ".g"];

// Matahari terbenam: ubah angka di sini untuk menggeser atau mengecilkan.
const SUNSET = {
  skyH: 30, // % tinggi layar yang jadi langit
  sky: "linear-gradient(#1a1040 0 35%,#5a2a86 35% 65%,#d8576f 65% 88%,#ffb35a 88%)",
  sun: 90, // diameter matahari (px)
  sink: 0.4, // bagian matahari yang tenggelam di bawah garis laut (0..1)
};
const WATER =
  "linear-gradient(#1b86ab 0 6%,#146f96 6% 16%,#0f5a80 16% 30%,#0b4568 30% 48%,#08324f 48% 68%,#06233b 68% 100%)";

export function buildScene(root: HTMLElement): void {
  // posisi dalam % tinggi layar
  const bubbles = [8, 22, 35, 48, 61, 74, 86, 93]
    .map(
      (l, i) =>
        `<i class="absolute bottom-[8%] block animate-bubble border-2 border-foam/70 bg-foam/10" style="left:${l}%;width:${6 + (i % 3) * 3}px;height:${6 + (i % 3) * 3}px;animation-delay:${-i * 0.9}s;animation-duration:${6 + (i % 4)}s"></i>`,
    )
    .join("");

  const stars = [
    [10, 4],
    [28, 12],
    [70, 6],
    [88, 14],
  ]
    .map(([l, t], i) => `<i class="absolute block size-1 animate-blink bg-foam" style="left:${l}%;top:${t}%;animation-delay:${-i * 0.37}s"></i>`)
    .join("");

  root.innerHTML = `
    <div class="absolute inset-x-0 top-0 overflow-hidden" style="height:${SUNSET.skyH}%;background:${SUNSET.sky}">
      ${stars}
      <div class="absolute left-1/2 -translate-x-1/2 sun-disc" style="width:${SUNSET.sun}px;height:${SUNSET.sun}px;bottom:-${Math.round(SUNSET.sun * SUNSET.sink)}px"></div>
    </div>
    <div class="absolute inset-x-0 bottom-0" style="top:${SUNSET.skyH}%;background:${WATER}"></div>
    <div class="absolute inset-x-0 overflow-hidden" style="top:calc(${SUNSET.skyH}% - 6px)"><div class="wave-strip w-[calc(100%+40px)] animate-wave"></div></div>

    <div class="absolute inset-x-0 h-[60%] opacity-[0.07]" style="top:${SUNSET.skyH}%;background:repeating-linear-gradient(100deg,#e9fff6 0 24px,transparent 24px 90px)"></div> style="background:repeating-linear-gradient(100deg,#e9fff6 0 24px,transparent 24px 90px)"></div>

    <div class="absolute left-0 top-[40%] animate-cruise-slow"><div class="animate-bob">${sprite(FISH2, 3)}</div></div>
    <div class="absolute left-0 top-[68%] animate-cruise" style="animation-delay:-30s;animation-duration:30s"><div class="animate-bob">${sprite(FISH, 3)}</div></div>

    ${bubbles}

    <div class="absolute inset-x-0 bottom-0 h-[7%] bg-[#c99a5b]"><div class="h-1 bg-sand"></div></div>
    <div class="absolute bottom-[6%] left-[4%] origin-bottom animate-sway">${sprite(CORAL, 5)}</div>
    <div class="absolute bottom-[6%] left-[22%] origin-bottom animate-sway" style="animation-delay:-1s">${sprite(KELP, 5)}</div>
    <div class="absolute bottom-[6%] right-[6%] origin-bottom animate-sway" style="animation-delay:-0.5s">${sprite(CORAL, 4)}</div>
    <div class="absolute bottom-[6%] right-[24%] origin-bottom animate-sway" style="animation-delay:-1.7s">${sprite(KELP, 4)}</div>
    <div class="absolute bottom-[6.5%] left-[40%] animate-crab">${sprite(CRAB, 3)}</div>
  `;
}

