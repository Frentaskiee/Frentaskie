// Isi menu beranda + pemandangan retro laut.
// Menu dibuat dari daftar MENU_ITEMS, jadi menambah fitur baru (misi, toko,
// galeri, dll) cukup menambah satu objek di sini.

import { MAPS, paintThumb } from "./maps.js";
import { drawShip } from "./ships.js";
import { BOSS_SPRITES, MINI_BOSS_SPRITES, MINI_SKULL, SURFACE_SUBS, pixelSvg } from "./sprites.js";
import type { MenuView } from "./types.js";

// ---------- Ikon (8x8) ----------
function icon(rows: string[], px = 3): string {
  const w = Math.max(...rows.map((r) => r.length));
  let rects = "";
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      if (row[x] !== "#") {
        x++;
        continue;
      }
      let e = x;
      while (e < row.length && row[e] === "#") e++;
      rects += `<rect x="${x}" y="${y}" width="${e - x}" height="1" fill="currentColor"/>`;
      x = e;
    }
  });
  return `<svg class="shrink-0" viewBox="0 0 ${w} ${rows.length}" width="${w * px}" height="${rows.length * px}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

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
  heart: icon([".##..##.", "########", "########", "########", ".######.", "..####..", "...##..."], 2),
  pause: icon([".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", "........"]),
};

export function bossIcon(bossId: string, px = 3, cls = "shrink-0"): string {
  return pixelSvg(BOSS_SPRITES[bossId] ?? BOSS_SPRITES.kraken, px, cls);
}

export function miniBossIcon(miniBossId: string, px = 2, cls = "shrink-0"): string {
  return pixelSvg(MINI_BOSS_SPRITES[miniBossId] ?? MINI_BOSS_SPRITES.ubur_raja, px, cls);
}

export function miniSkullIcon(px = 3, cls = "shrink-0"): string {
  return pixelSvg(MINI_SKULL, px, cls);
}

// ---------- Beranda ----------
export interface MenuState {
  ship: string;
  shipId: string;
  map: string;
  mapIndex: number;
  level: number;
  levelCount: number;
  best: number;
  sound: boolean;
}

// Kartu pilihan di atas tombol MULAI: dibuat sederhana (label, gambar, nama).
export function renderPicks(root: HTMLElement, s: MenuState): void {
  const card = (go: string, tag: string, visual: string, name: string): string =>
    `<button type="button" data-go="${go}" class="flex min-w-0 flex-col items-center gap-1.5 border-2 border-lagoon bg-abyss/95 px-1.5 py-2 text-foam shadow-[inset_0_2px_0_rgb(255_255_255/0.08),0_4px_0_var(--color-ink)] transition-transform duration-75 active:translate-y-0.5">` +
    `<span class="font-pixel text-[6px] tracking-wider text-lagoon">${tag}</span>` +
    `<span class="grid h-10 place-items-center">${visual}</span>` +
    `<span class="w-full truncate font-pixel text-[6.5px] leading-tight text-foam">${name}</span></button>`;

  root.innerHTML =
    card("maps", "MAP", `<canvas data-home-map width="96" height="56" class="h-10 w-16 border-2 border-ink"></canvas>`, s.map.toUpperCase()) +
    card("ships", "KAPAL", `<img src="${shipPortrait(s.shipId)}" alt="" class="h-10 w-10 object-contain [image-rendering:pixelated]">`, s.ship.toUpperCase()) +
    card("levels", "LEVEL", `<b class="font-pixel text-[18px] leading-none text-lagoon">${String(s.level).padStart(2, "0")}</b>`, `DARI ${s.levelCount}`);

  const mapCv = root.querySelector<HTMLCanvasElement>("canvas[data-home-map]");
  if (mapCv && MAPS[s.mapIndex]) paintThumb(mapCv, MAPS[s.mapIndex]);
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

// Gambar kapal pilihan untuk kartu beranda: dilukis sekali per kapal, lalu dipakai ulang.
const portraits = new Map<string, string>();
export function shipPortrait(id: string): string {
  const hit = portraits.get(id);
  if (hit) return hit;
  const size = 80;
  const scale = 2;
  const cv = document.createElement("canvas");
  cv.width = cv.height = size * scale;
  const c = cv.getContext("2d");
  if (!c) return "";
  c.scale(scale, scale);
  c.imageSmoothingEnabled = false;
  drawShip(c, id, size / 2, size / 2 + 2, 0.1, 1, false);
  const url = cv.toDataURL();
  portraits.set(id, url);
  return url;
}

// ---------- Pemandangan beranda (senja polos + kapal selam di permukaan) ----------
const SUNSET = {
  skyH: 38, // % tinggi layar yang jadi langit
  sky: "linear-gradient(#26174a 0 28%,#692b6e 28% 55%,#d9536f 55% 80%,#ffa35b 80%)",
  sun: 92, // diameter matahari (px)
  sink: 0.44, // bagian matahari yang tenggelam di bawah garis laut (0..1)
};
const WATER =
  "linear-gradient(#1b7fa4 0 8%,#14688c 8% 22%,#0f5375 22% 40%,#0b405d 40% 60%,#072d46 60% 80%,#041d31 80% 100%)";

function surfaceSubMarkup(shipId: string): string {
  const art = SURFACE_SUBS[shipId] ?? SURFACE_SUBS.kolibri;
  return (
    `<div class="animate-bob">${pixelSvg(art, 3, "block")}</div>` +
    `<div class="mt-1 flex flex-col items-center gap-1 opacity-55" aria-hidden="true">` +
    `<span class="block h-[2px] w-12 bg-sun/80"></span>` +
    `<span class="block h-[2px] w-8 bg-sun/60"></span>` +
    `<span class="block h-[2px] w-4 bg-sun/40"></span>` +
    `</div>`
  );
}

export function buildScene(root: HTMLElement, shipId = "kolibri"): void {
  const dots = [
    [12, 46],
    [28, 54],
    [45, 49],
    [68, 58],
    [84, 44],
    [20, 66],
    [56, 64],
    [78, 70],
    [35, 76],
    [90, 60],
  ]
    .map(([l, t], i) => `<i class="absolute block size-[2px] bg-foam/25" style="left:${l}%;top:${t}%;opacity:${0.2 + (i % 3) * 0.15}"></i>`)
    .join("");

  root.innerHTML = `
    <div class="absolute inset-x-0 top-0 overflow-hidden" style="height:${SUNSET.skyH}%;background:${SUNSET.sky}">
      <div class="absolute left-1/2 -translate-x-1/2 sun-disc" style="width:${SUNSET.sun}px;height:${SUNSET.sun}px;bottom:-${Math.round(SUNSET.sun * SUNSET.sink)}px"></div>
    </div>
    <div class="absolute inset-x-0 bottom-0" style="top:${SUNSET.skyH}%;background:${WATER}"></div>
    <div class="absolute inset-x-0 overflow-hidden" style="top:calc(${SUNSET.skyH}% - 3px)"><div class="wave-strip w-[calc(100%+32px)] animate-wave"></div></div>

    <div class="absolute inset-x-0 h-[62%] opacity-[0.07]" style="top:${SUNSET.skyH}%;background:repeating-linear-gradient(102deg,#e9fff6 0 26px,transparent 26px 96px)"></div>
    ${dots}

    <div id="home-surface-sub" data-ship="${shipId}" class="absolute left-1/2 flex -translate-x-1/2 flex-col items-center" style="top:calc(${SUNSET.skyH}% - 18px)">
      ${surfaceSubMarkup(shipId)}
    </div>
  `;
}

export function updateSceneSub(root: HTMLElement, shipId: string): void {
  const host = root.querySelector<HTMLElement>("#home-surface-sub");
  if (!host || host.dataset.ship === shipId) return;
  host.dataset.ship = shipId;
  host.innerHTML = surfaceSubMarkup(shipId);
}
