// Isi menu beranda + pemandangan retro laut.
// Menu dibuat dari daftar MENU_ITEMS, jadi menambah fitur baru (misi, toko,
// galeri, dll) cukup menambah satu objek di sini.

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
  clock: icon([".######.", "#......#", "#..#...#", "#..#...#", "#..###.#", "#......#", ".######.", "........"]),
  back: icon(["...#....", "..##....", ".#######", "########", ".#######", "..##....", "...#....", "........"]),
  heart: bitmap([".##..##.", "########", "########", "########", ".######.", "..####..", "...##..."], (c) => (c === "#" ? "currentColor" : null), 2, "shrink-0"),
  pause: icon([".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", ".##..##.", "........"]),
};

// ---------- Daftar menu beranda ----------
export interface MenuState {
  ship: string;
  map: string;
  level: number;
  best: number;
  sound: boolean;
}

export interface MenuItem {
  id: string;
  label: string;
  icon: string;
  go?: MenuView; // buka layar menu lain
  act?: "sound"; // aksi langsung
  soon?: boolean; // belum tersedia (tampil terkunci)
  sub?: (s: MenuState) => string; // teks kecil di bawah label
  accent: string; // class warna latar tombol
}

export const MENU_ITEMS: MenuItem[] = [
  { id: "maps", label: "Map", icon: ICONS.map, go: "maps", sub: (s) => s.map, accent: "bg-lagoon" },
  { id: "ships", label: "Kapal", icon: ICONS.ship, go: "ships", sub: (s) => s.ship, accent: "bg-sun" },
  { id: "levels", label: "Level", icon: ICONS.level, go: "levels", sub: (s) => `Level ${s.level}`, accent: "bg-kelp" },
  { id: "scores", label: "Skor", icon: ICONS.trophy, go: "scores", sub: (s) => `Rekor ${s.best}`, accent: "bg-coral" },
  { id: "sound", label: "Suara", icon: ICONS.sound, act: "sound", sub: (s) => (s.sound ? "Nyala" : "Mati"), accent: "bg-orchid" },
  { id: "settings", label: "Setelan", icon: ICONS.gear, go: "settings", sub: () => "Grafis, kontrol", accent: "bg-sand" },
  { id: "missions", label: "Misi", icon: ICONS.clock, soon: true, sub: () => "Segera", accent: "bg-ocean" },
  { id: "shop", label: "Toko", icon: ICONS.clock, soon: true, sub: () => "Segera", accent: "bg-ocean" },
];

export function renderMenuGrid(root: HTMLElement, s: MenuState): void {
  let h = "";
  for (const it of MENU_ITEMS) {
    const ic = it.id === "sound" && !s.sound ? ICONS.mute : it.icon;
    const attrs = it.soon ? "disabled" : it.go ? `data-go="${it.go}"` : `data-act="${it.act}"`;
    h +=
      `<button type="button" ${attrs} class="pixel-btn flex items-center gap-2 px-2 py-2 text-left text-ink ${it.accent}">` +
      `${ic}<span class="min-w-0 flex-1"><span class="block truncate font-pixel text-[9px] leading-tight">${it.label}</span>` +
      `<span class="mt-1 block truncate font-body text-[11px] leading-none opacity-70">${it.sub ? it.sub(s) : ""}</span></span></button>`;
  }
  root.innerHTML = h;
}

// ---------- Pemandangan beranda ----------
const SUB = [
  "..............kkkk.............",
  ".............kyyyyk............",
  ".............kyccyk............",
  "......kkkkkkkkyyyykkkkkkk......",
  "....kkyyyyyyyyyyyyyyyyyyykk....",
  "..rkyyyyyyyyyyyyyyyyyyyyyyyk...",
  ".rrkyycckyyycckyyycckyyyyyyk...",
  "..rkyyyyyyyyyyyyyyyyyyyyyyyk...",
  "....kYYYYYYYYYYYYYYYYYYYYYk....",
  ".....kkYYYYYYYYYYYYYYYYYkk.....",
  ".......kkkkkkkkkkkkkkkkk.......",
];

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

const SKY =
  "linear-gradient(#1a1040 0 12%,#241552 12% 24%,#341a66 24% 36%,#4b2180 36% 48%,#732b8c 48% 60%,#a63d88 60% 72%,#d8576f 72% 84%,#f58a5a 84% 94%,#ffb35a 94%)";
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
    [24, 11],
    [47, 3],
    [66, 9],
    [82, 5],
    [91, 13],
    [35, 17],
  ]
    .map(([l, t], i) => `<i class="absolute block size-1 animate-blink bg-foam" style="left:${l}%;top:${t}%;animation-delay:${-i * 0.37}s"></i>`)
    .join("");

  root.innerHTML = `
    <div class="absolute inset-x-0 top-0 h-[36%]" style="background:${SKY}"></div>
    ${stars}
    <div class="absolute left-1/2 top-[15%] size-[150px] -translate-x-1/2 sun-disc"></div>
    <div class="absolute inset-x-0 top-[36%] bottom-0" style="background:${WATER}"></div>
    <div class="absolute inset-x-0 top-[calc(36%-6px)] overflow-hidden"><div class="wave-strip w-[calc(100%+40px)] animate-wave"></div></div>

    <div class="absolute inset-x-0 top-[36%] h-[60%] opacity-[0.07]" style="background:repeating-linear-gradient(100deg,#e9fff6 0 24px,transparent 24px 90px)"></div>

    <div class="absolute left-0 top-[44%] animate-cruise-slow"><div class="animate-bob">${sprite(FISH2, 3)}</div></div>
    <div class="absolute left-0 top-[38%] animate-cruise" style="animation-delay:-14s"><div class="animate-bob">${sprite(SUB, 3)}</div></div>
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

