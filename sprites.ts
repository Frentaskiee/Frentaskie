// Sprite pixel art untuk kapal selam di permukaan beranda, 6 bos,
// dan 2 contoh mini bos Laut Dalam (sesuai Rancangan map boss dan tahap).

export interface PixelArt {
  rows: string[];
  pal: Record<string, string>;
}

const BASE_PAL: Record<string, string> = {
  k: "#04101c", // garis tepi gelap
  w: "#ffffff", // putih terang
  f: "#e9fff6", // putih busa
  y: "#ffd23f", // kuning emas
  Y: "#e89a1d", // emas tua
  o: "#ff9a3c", // oranye
  O: "#ea580c", // oranye tua
  r: "#ef4444", // merah
  R: "#991b1b", // merah tua
  h: "#f87171", // merah muda terang
  p: "#ec4899", // pink
  P: "#f472b6", // pink terang
  m: "#fbcfe8", // pink pucat
  v: "#8b5cf6", // ungu
  V: "#a78bfa", // ungu muda
  u: "#6d28d9", // ungu tua
  U: "#312e81", // nila gelap
  n: "#141033", // hitam nila
  c: "#1ec2b5", // toska
  C: "#0f766e", // toska tua
  t: "#5eead4", // toska cerah
  b: "#60a5fa", // biru es
  B: "#bae6fd", // biru es muda
  i: "#e0f2fe", // putih es
  d: "#2563eb", // biru dalam
  g: "#34d399", // hijau zamrud
  G: "#059669", // hijau tua
  a: "#a7f3d0", // hijau pucat
  z: "#22d3ee", // sian
  Z: "#0891b2", // sian tua
  l: "#c084fc", // lavender
  L: "#f3e8ff", // putih lavender
  e: "#facc15", // kuning listrik
  E: "#ca8a04", // kuning listrik tua
  q: "#fef9c3", // krem terang
  s: "#92400e", // kayu coklat
  S: "#b45309", // kayu terang
  x: "#78350f", // kayu gelap
  j: "#f5f5f4", // putih tulang
  J: "#d6d3d1", // abu tulang
  D: "#450a0a", // merah naga gelap
  M: "#7f1d1d", // merah naga
};

// ---------- Render SVG & Canvas ----------
export function pixelSvg(art: PixelArt, px: number, cls = ""): string {
  const w = Math.max(...art.rows.map((r) => r.length));
  const h = art.rows.length;
  let rects = "";
  art.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = ch === "." ? null : (art.pal[ch] ?? BASE_PAL[ch] ?? null);
      if (!fill) {
        x++;
        continue;
      }
      let end = x;
      while (end < row.length && row[end] === ch) end++;
      rects += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${fill}"/>`;
      x = end;
    }
  });
  return `<svg class="${cls}" viewBox="0 0 ${w} ${h}" width="${w * px}" height="${h * px}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}

export function drawPixelSprite(
  ctx: CanvasRenderingContext2D,
  art: PixelArt,
  x: number,
  y: number,
  px: number,
  hit: boolean | string = false, // true = putih, string = warna paksa (siluet)
): void {
  const w = Math.max(...art.rows.map((r) => r.length));
  const h = art.rows.length;
  const ox = Math.round(x - (w * px) / 2);
  const oy = Math.round(y - (h * px) / 2);
  art.rows.forEach((row, ry) => {
    let rx = 0;
    while (rx < row.length) {
      const ch = row[rx];
      const fill = ch === "." ? null : (art.pal[ch] ?? BASE_PAL[ch] ?? null);
      if (!fill) {
        rx++;
        continue;
      }
      let end = rx;
      while (end < row.length && row[end] === ch) end++;
      ctx.fillStyle = typeof hit === "string" ? hit : hit ? "#ffffff" : fill;
      ctx.fillRect(ox + rx * px, oy + ry * px, (end - rx) * px, px);
      rx = end;
    }
  });
}

// ---------- 5 Kapal Selam di Permukaan Beranda ----------
// ID mengikuti SHIPS di src/ships.ts: kolibri, elang (Hiu), badai (Paus), siluman, petir (Belut),
// trisula, naga (Naga Laut), duyung (Putri Duyung).
export const SURFACE_SUBS: Record<string, PixelArt> = {
  kolibri: {
    pal: {},
    rows: [
      "..........kk..........",
      ".........kzzk.........",
      "........kzwwzk........",
      "....kkkkzzzzzzkkkk....",
      "..kkzzzzzZzzZzzzzzkk..",
      ".kzzzzzZzwzwzwZzzzzzk.",
      "kZZZZZZZZZZZZZZZZZZZZk",
    ],
  },
  elang: {
    pal: {},
    rows: [
      "...........kk.........",
      "..........kggk........",
      ".........kggGk........",
      "......kkkgggGkkkk.....",
      "...kkkgggggggggggk....",
      ".kkggggaaaggagggggkk..",
      "kGGGGGGGGGGGGGGGGGGGk.",
    ],
  },
  badai: {
    pal: {},
    rows: [
      ".......kkkkkkkk.......",
      "......koooooooook.....",
      "...kkkoooqqqqooookkk..",
      ".kkooooooooOOoooooook.",
      "koooOqOoOqOoOqOoOoooOk",
      "kOOOOOOOOOOOOOOOOOOOOk",
    ],
  },
  siluman: {
    pal: {},
    rows: [
      ".........kkkk.........",
      "........kvllvk........",
      "....kkkkvvvvvvkkkk....",
      ".kkkUUUUvUllUvUUUUkkk.",
      "kUUUUUUUvUUUUvUUUUUUUk",
      ".knnnnnnnnnnnnnnnnnnk.",
    ],
  },
  trisula: {
    pal: {},
    rows: [
      ".......y..yy..y.......",
      ".......y..yy..y.......",
      ".......yy.yy.yy.......",
      "........yyyyyy........",
      ".........yyyy.........",
      "....kkkkkkyykkkkkk....",
      "..kkbbbbbbyybbbbbbkk..",
      ".kddddddddddddddddddk.",
    ],
  },
  naga: {
    pal: {},
    rows: [
      "....y..........y......",
      "....ky.kkkkkk.yk......",
      ".....kkttttttkkk......",
      "..kk.ktwktkwtktkk.kk..",
      ".kccCkttttttttkkCcck..",
      "kCcCcCcCcCcCcCcCcCcCck",
      ".kCCCCCCCCCCCCCCCCCCk.",
    ],
  },
  duyung: {
    pal: {},
    rows: [
      "..........kk..........",
      ".........kwwk.........",
      "........kmmwmk........",
      "....kkkkPPPPPPkkkk....",
      "..kkPPlPPlPPlPPlPPkk..",
      ".kPlPPlPPlPPlPPlPPlPk.",
      "kvvvvvvvvvvvvvvvvvvvvk",
    ],
  },
  petir: {
    pal: {},
    rows: [
      ".k................k...",
      ".k.kkkk......kkkk.k...",
      ".kkeeeekkkkkkeeeekkk..",
      "keeeekqqekeeekqqekeeek",
      "kEEEEkEEEkEEEkEEEkEEEk",
    ],
  },
};

// ---------- Ikon Tengkorak Mini Bos (untuk grid level 5 & 10) ----------
export const MINI_SKULL: PixelArt = {
  pal: {},
  rows: [
    "..kkkkkk..",
    ".koooooook",
    "koooooooko",
    "kokkoookko",
    "kokkoookko",
    "koooookooo",
    ".kokokoko.",
    ".kokokoko.",
    "..kkkkkk..",
  ],
};

// ---------- 6 Bos Utama ----------
export const BOSS_SPRITES: Record<string, PixelArt> = {
  kraken: {
    pal: {},
    rows: [
      "....kkkkkkkkkk....",
      "..kkVVVVVVVVVVkk..",
      ".kVVVVVVVVVVVVVVk.",
      "kVVvvvvvvvvvvvvVVk",
      "kvvvwwwvvvvwwwvvvk",
      "kvvvwkwvvvvvkwvvvk",
      "kvvvwwwvvvvwwwvvvk",
      "kvvvvvvvyyvvvvvvvk",
      "kuuuuuuyYYyuuuuuuk",
      "kvkukuukyykuukukvk",
      "kvkvkvkvkvkvkvkvkv",
      "kukukukukukukukuku",
      "kvkvkvkvkvkvkvkvkv",
      ".k.k.k.k..k.k.k.k.",
    ],
  },
  guardian_reef: {
    pal: {},
    rows: [
      "..kk..kk..kk..kk..",
      ".kPPkkPPkkPPkkPPk.",
      "..kppppppppppppk..",
      "..kcccccccccccck..",
      ".kcwwccccccccwwck.",
      ".kcwkcccccccckwck.",
      "kkccccccyycccccckk",
      "kPPcccyyOOyycccPPk",
      "kPPcccOOOOOOcccPPk",
      "kkcccccccccccccCkk",
      "..kCCckkkkkkcCCk..",
      "..kCCk......kCCk..",
      "..kkkk......kkkk..",
    ],
  },
  leviathan_beku: {
    pal: {},
    rows: [
      ".......k..k.......",
      "..kk..kiBBik..kk..",
      ".kBik.kBBBBk.kiBk.",
      "kBBBBkkBBBBkkBBBBk",
      "kBBBBBBBBBBBBBBBBk",
      "kBbbzzBBBBBBzzbbBk",
      "kBbBiiBBBBBBiiBbBk",
      ".kbbbbBBBBBBbbbbk.",
      "..kbbddBBBBddbbk..",
      "...kddddddddddk...",
      "....kddBBBBddk....",
      ".....kddddddk.....",
      "......kkkkkk......",
    ],
  },
  kapten_karam: {
    pal: {},
    rows: [
      "....kkkkkkkkkk....",
      "...kjjjjjjjjjjk...",
      "...kjjkkjjkkjjk...",
      "...kjjkkjjkkjjk...",
      "..kkJJJJJJJJJJkk..",
      ".kssssssssssssssk.",
      "ksyyssskkkksssyySk",
      "ksssssskkkkssssssk",
      "ksyysssxxxxsssyySk",
      "kssssssxxxxssssssk",
      ".kxxxxxxxxxxxxxxk.",
      "..kkkkkkkkkkkkkk..",
    ],
  },
  naga_magma: {
    pal: {},
    rows: [
      ".kk............kk.",
      "kDDk...kkkk...kDDk",
      "kDDkk.kMMMMk.kkDDk",
      ".kDMMkMMMMMMkMMDk.",
      ".kMMMMMyMMMyMMMMk.",
      "kMoMMMykMMkyMMMoMk",
      "kMOOkkkkkkkkkkOOMk",
      "kMMkwwkwwwwkwwkMMk",
      "kMMkyyyyyyyyyykMMk",
      ".kMkoooooooooookMk",
      "..kkkkkkkkkkkkkk..",
    ],
  },
  pemakan_cahaya: {
    pal: {},
    rows: [
      ".......kttk.......",
      ".......kffk.......",
      "....kkkkCCkkkk....",
      "..kkUUUUUUUUUUkk..",
      ".kUUUUnnnnnnUUUUk.",
      "kUlLLUUnnnnUULLllk",
      "kUlwLUUnnnnUULwllk",
      "kUlLLUUnnnnUULLllk",
      "kUUnkkkkkkkkkknUUk",
      "kUUnwkwnwkwnwknUUk",
      ".kUnwnkwnkwnwknUk.",
      "..kkkkkkkkkkkkkk..",
    ],
  },
};

// ---------- 12 Mini Bos (2 per map, 6 map) ----------
export const MINI_BOSS_SPRITES: Record<string, PixelArt> = {
  // Map 1: Laut Dalam
  ubur_raja: {
    pal: {},
    rows: [
      "....kykykykyk.....",
      "....kyyyyyyyk.....",
      "..kkPPPPPPPPPkk...",
      ".kPPmmmmmmmmmPPk..",
      "kPPpppppppppppPPk.",
      "kpppwkpppppwkpppk.",
      "kpppppppppppppppk.",
      "kPPPPPPPPPPPPPPPk.",
      ".kpkPkpkPkpkPkpk..",
      ".kVkpkVkpkVkpkVk..",
      "..k.k.k.k.k.k.k...",
    ],
  },
  lampu_maut: {
    pal: {},
    rows: [
      ".......kyyk.......",
      ".......kqqk.......",
      "........kk........",
      "..kkkkkkkkkkkkkk..",
      ".khhhhhhhhhhhhhhk.",
      "krrrrrrkrrkrrrrrrk",
      "krrrwkrrrrrrwkrrrk",
      "krrrrrrrrrrrrrrrrk",
      "kRkkkkkkkkkkkkkkRk",
      "kRkwwkwwkwwkwwkwwk",
      ".kRkkkkkkkkkkkkRk.",
      "..kkkkkkkkkkkkkk..",
    ],
  },

  // Map 2: Terumbu
  kepiting_karang: {
    pal: {},
    rows: [
      ".kkk..........kkk.",
      "kOOOk........kOOOk",
      "kOkOk..kkkk..kOkOk",
      ".kOk.kkoooook.kOk.",
      "..kkkooooooooookk.",
      ".kkoowkkoowkkoook.",
      ".kkooooooooooooook",
      ".kOkkOOOOOOOOOkkOk",
      ".k.k.k.k..k.k.k.k.",
      "k..k..........k..k",
    ],
  },
  ikan_singa: {
    pal: {},
    rows: [
      "..k..k..kk..k..k..",
      ".khkkhkkffkkhkkhk.",
      "kffrrrrrrrrrrrrffk",
      "krrhffrrrrrrffhrrk",
      "krrrwkffffffkwrrrk",
      "kffrrrrrrrrrrrrffk",
      ".khhffrrffrrffhhk.",
      "..kffrrrrrrrrffk..",
      "...k.k..kk..k.k...",
    ],
  },

  // Map 3: Samudra Es
  narwhal_tombak: {
    pal: {},
    rows: [
      ".......kiiik......",
      ".......kBBBk......",
      "......kkiiikk.....",
      "....kkBBBBBBBkk...",
      "..kkBbbBBBBBBbbkk.",
      ".kBbbwkBBBBBBkwbbk",
      "kBbbbbbbbbbbbbbbBk",
      ".kbbbbddddddbbbbk.",
      "..kkkkkkBBkkkkkk..",
      ".......kBBk.......",
      ".......kiik.......",
      "........kk........",
    ],
  },
  kristal_hidup: {
    pal: {},
    rows: [
      "........kk........",
      "......kBiiBk......",
      "....kkBiiiiBkk....",
      "..kkBBbbzzbbBBkk..",
      ".kBBbbzzwwzzbbBBk.",
      "kBbbzzzwkkwzzzbbBk",
      ".kBBbbzzwwzzbbBBk.",
      "..kkBBbbzzbbBBkk..",
      "....kkBddddBkk....",
      "......kBddBk......",
      "........kk........",
    ],
  },

  // Map 4: Kapal Karam
  hantu_jangkar: {
    pal: {},
    rows: [
      "......kkkkkk......",
      ".....kttttttk.....",
      ".....ktkttktk.....",
      "..kkkkttttttkkkk..",
      ".kttttaaaaaaatttk.",
      "..kkkk..kk..kkkk..",
      "........ktk.......",
      ".kk.....ktk.....kk",
      "kttk....ktk...kttk",
      ".kttk..ktttk..kttk",
      "..kktttttttttttkk.",
      "....kkkkkkkkkkk...",
    ],
  },
  gurita_meriam: {
    pal: {},
    rows: [
      "....kkkkkkkkkk....",
      "..kkSSSSSSSSSSkk..",
      ".kSSssssssssssSSk.",
      "ksssyksssssskysssk",
      "ksssssxxkkxxsssssk",
      "kssssskJJJJksssssk",
      "kxxxxxkJkkJkxxxxxk",
      ".ksksksJkkJsksksk.",
      "kskskskkkkkksksksk",
      ".k.k.k......k.k.k.",
    ],
  },

  // Map 5: Palung Magma
  kepiting_lava: {
    pal: {},
    rows: [
      ".kkk..........kkk.",
      "kYYyk........kyYYk",
      "kYkOk..kkkk..kOkYk",
      ".kOk.kkDDDDkk.kOk.",
      "..kkkDDyyyyDDkkk..",
      ".kDDyDDwkkwDDyDDk.",
      "kDDoDDDDDDDDDDoDDk",
      ".kDDkOOOOOOOOkkDk.",
      ".k.k.k.k..k.k.k.k.",
      "k..k..........k..k",
    ],
  },
  ular_api: {
    pal: {},
    rows: [
      "..k..k......k..k..",
      ".koook......koook.",
      ".kDDookkkkkkooDDk.",
      "kDDRRrrrrrrrrRRDDk",
      "kDRRywkRRRRkwyRRDk",
      "kDDRrrrrrrrrrrRDDk",
      ".kDkwwkwwwwkwwkDk.",
      "..kDkyyyyyyyykDk..",
      "...kkooooooookk...",
      ".....kkkkkkkk.....",
    ],
  },

  // Map 6: Palung Gelap
  ikan_lentera: {
    pal: {},
    rows: [
      ".......kttk.......",
      ".......kffk.......",
      "........kk........",
      "..kkUUUUUUUUUUkk..",
      ".kUUuUUUUUUUUuUUk.",
      "kUUlwUUUtnUUUwlUUk",
      "kUUUtUUUnnUUUtUUUk",
      "kUUnkkkkkkkkkknUUk",
      "kUUnwkwnwkwnwknUUk",
      ".kUnnnnnnnnnnnnUk.",
      "..kkkkkkkkkkkkkk..",
    ],
  },
  mata_dalam: {
    pal: {},
    rows: [
      "..k...kkkkkk...k..",
      ".kUk.kUUUUUUk.kUk.",
      "kUUnkUULLLLUUknUUk",
      ".kUUULLwwwwLLUUUk.",
      "kUUULLwwrkwwLLUUUk",
      "kUUULLwwkkwwLLUUUk",
      "kUUULLwwrkwwLLUUUk",
      ".kUUULLwwwwLLUUUk.",
      "kUUnkUULLLLUUknUUk",
      ".kUk.kUUUUUUk.kUk.",
      "..k...kkkkkk...k..",
    ],
  },
};

export function bossSprite(id: string): PixelArt {
  return BOSS_SPRITES[id] ?? BOSS_SPRITES.kraken;
}

export function miniBossSprite(id: string): PixelArt {
  return MINI_BOSS_SPRITES[id] ?? MINI_BOSS_SPRITES.ubur_raja;
}

export function drawBossPixel(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  px = 4,
  hit = false,
): void {
  drawPixelSprite(ctx, bossSprite(id), x, y, px, hit);
}

export function drawMiniBossPixel(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  px = 3,
  hit = false,
): void {
  drawPixelSprite(ctx, miniBossSprite(id), x, y, px, hit);
}
