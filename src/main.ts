import { fetchScores, submitScore } from "./api.js";
import { Sfx } from "./audio.js";
import {
  drawBanner,
  drawBoss,
  drawBossBar,
  drawBullet,
  drawCombo,
  drawEnemy,
  drawEnemyBullet,
  drawFloatTexts,
  drawLevelBar,
  drawLevelUp,
  drawParticles,
  drawPowerUp,
  drawShieldRing,
  drawMagnetField,
  drawEffectHud,
  POWER_COLOR,
  drawStars,
  drawWeaponPips,
  levelColor,
} from "./draw.js";
import { fx, setTier, tierFor } from "./fx.js";
import type { QualitySetting, Tier } from "./fx.js";
import { Joystick } from "./joystick.js";
import {
  BOSSES,
  ENEMIES,
  LEVEL_COUNT,
  SHOOTER_KINDS,
  bossHp,
  bossKind,
  levelCfg,
  pickKind,
} from "./levels.js";
import { MAPS, drawBackground, mapIndex, paintThumb } from "./maps.js";
import { BOSS_SCRIPTS, drawStrikes, stepStrike, strikeActive, strikeHits } from "./bosses.js";
import type { BossHost } from "./bosses.js";
import { HAZARD_TRAITS, drawDarkness, drawHazards, hazardActive, hazardInterval, hitsCircle, spawnHazard, stepHazard } from "./hazards.js";
import type { Hazard } from "./hazards.js";
import { ICONS, bossIcon, buildScene, miniBossIcon, miniSkullIcon, renderMenuGrid, renderPicks, updateSceneSub } from "./menu.js";
import type { MenuState } from "./menu.js";
import { SHIPS, drawShip, pattern, shipIndex } from "./ships.js";
import type { ShipDef } from "./ships.js";
import type {
  Banner,
  Boss,
  Bullet,
  Enemy,
  EnemyBullet,
  FloatText,
  Particle,
  PowerKind,
  PowerUp,
  ScoreRow,
  Star,
  View,
  WasmApi,
} from "./types.js";

const W = 360;
const H = 560;
const MAX_WEAPON = 4;
const BEST_KEY = "selam-samudra-best";
const NAME_KEY = "selam-samudra-name";
const SOUND_KEY = "selam-samudra-sound";
const SHIP_KEY = "selam-samudra-ship";
const LEVEL_KEY = "selam-samudra-level";
const UNLOCK_KEY = "selam-samudra-unlocked";
const MAP_KEY = "selam-samudra-map";
const PROG_KEY = "selam-samudra-progress";
const QUALITY_KEY = "selam-samudra-quality";
const AUTOTIER_KEY = "selam-samudra-autotier";
const HAND_KEY = "selam-samudra-hand";
const DECK_KEY = "selam-samudra-deck";
const COMBO_WINDOW = 3; // detik untuk menyambung kombo
const MAX_EBULLETS = 160; // batas peluru musuh di layar
const PLAYER_MIN_Y = H * 0.45; // kapal boleh naik sampai separuh layar
const PLAYER_MAX_Y = H - 36;
const TOUCH_SENS = 1.35; // geser jari (cadangan kalau panel kontrol disembunyikan)

// Ukuran kanvas pratinjau di menu kapal
const PW = 280;
const PH = 170;

type GameState = "menu" | "playing" | "paused" | "over";
type Phase = "play" | "warn" | "boss" | "clear";

const store = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      /* localStorage diblok, abaikan */
    }
  },
};

// Pindahin data dari nama key lama (kolibri-kosmik-*) sekali saja,
// supaya rekor dan level yang sudah kebuka nggak hilang.
function migrateKeys(): void {
  for (const k of ["best", "name", "sound", "ship", "level", "unlocked"]) {
    const old = store.get(`kolibri-kosmik-${k}`);
    if (old !== null && store.get(`selam-samudra-${k}`) === null) {
      store.set(`selam-samudra-${k}`, old);
    }
  }
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

// Progres tiap map: u = level tertinggi yang terbuka, c = bos akhir sudah dikalahkan.
interface MapProgress {
  u: number;
  c: boolean;
}
type ProgressMap = Record<string, MapProgress>;

function saveProgress(p: ProgressMap): void {
  store.set(PROG_KEY, JSON.stringify(p));
}

function loadProgress(legacyMap: number): ProgressMap {
  const data: ProgressMap = {};
  const raw = store.get(PROG_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Record<string, Partial<MapProgress>>;
      for (const m of MAPS) {
        const v = parsed?.[m.id];
        if (v && typeof v.u === "number") data[m.id] = { u: clamp(Math.floor(v.u), 1, LEVEL_COUNT), c: v.c === true };
      }
      return data;
    } catch {
      /* data rusak, mulai dari migrasi di bawah */
    }
  }
  // Migrasi sekali: dulu progres level berlaku untuk semua map. Pindahkan ke map yang
  // terakhir dipilih, dan anggap map sebelumnya sudah tamat supaya map itu tetap bisa dibuka.
  const old = clamp(parseInt(store.get(UNLOCK_KEY) ?? "1", 10) || 1, 1, LEVEL_COUNT);
  MAPS.forEach((m, i) => {
    if (i < legacyMap) data[m.id] = { u: old, c: true };
  });
  data[MAPS[legacyMap].id] = { u: old, c: false };
  saveProgress(data);
  return data;
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Elemen #${id} tidak ada`);
  return node as T;
}

// Tampilkan / sembunyikan elemen dengan mengganti class display-nya.
function setShown(node: Element, show: boolean, display: string): void {
  node.classList.toggle("hidden", !show);
  node.classList.toggle(display, show);
}

async function loadWasm(): Promise<WasmApi> {
  const url = "../pkg/game_core.js";
  const mod = (await import(url)) as WasmApi;
  await mod.default();
  return mod;
}

// Pengali skor: x1 di awal, +1 tiap 5 kombo, maksimal x5.
function comboMultiplier(combo: number): number {
  return Math.min(1 + Math.floor(combo / 5), 5);
}

function vibrate(ms: number): void {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* tidak didukung */
  }
}

// Bikin peluru dari pola senjata kapal.
function buildShots(ship: ShipDef, weapon: number, x: number, y: number, baseDmg: number): Bullet[] {
  const dmg = Math.max(1, Math.round(baseDmg * ship.dmg));
  return pattern(ship.id, weapon).map((s) => ({
    x: x + s.dx,
    y: y - 30,
    vx: s.vx,
    vy: s.vy,
    r: s.r,
    dmg,
    level: weapon,
    kind: s.kind,
    accent: ship.accent,
    pierce: s.pierce ?? 0,
    splash: s.splash ?? 0,
    homing: s.homing ?? false,
    wave: s.wave ?? 0,
    phase: s.phase ?? 0,
    age: 0,
    hits: [],
  }));
}

// Gerakkan satu peluru. Peluru pelacak membelok ke musuh terdekat di depannya.
function stepBullet(b: Bullet, dt: number, targets: { x: number; y: number }[]): void {
  b.age += dt;
  if (b.wave > 0) b.vx = Math.cos(b.age * 18 + b.phase) * 18 * b.wave;
  if (b.homing) {
    const sp = Math.min(Math.hypot(b.vx, b.vy) + 520 * dt, 470);
    let a = Math.atan2(b.vx, -b.vy);
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const t of targets) {
      if (t.y < -5 || t.y > b.y) continue;
      const d = (t.x - b.x) ** 2 + (t.y - b.y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    if (best) {
      const want = Math.atan2(best.x - b.x, -(best.y - b.y));
      const diff = Math.atan2(Math.sin(want - a), Math.cos(want - a));
      const turn = 4.2 * dt;
      a += clamp(diff, -turn, turn);
    }
    b.vx = Math.sin(a) * sp;
    b.vy = -Math.cos(a) * sp;
  }
  b.x += b.vx * dt;
  b.y += b.vy * dt;
}

async function main(): Promise<void> {
  migrateKeys();

  // ---------- Elemen UI ----------
  // Pemandangan dan menu digambar dulu, sebelum wasm selesai dimuat,
  // supaya layar pertama langsung muncul.
  const $app = el("app");
  const $scene = el("scene");
  buildScene($scene, SHIPS[shipIndex(store.get(SHIP_KEY))].id);
  const $menu = el("menu");
  const $overlay = el("overlay");
  const $stage = el("stage");
  const $scan = el("scan");
  const $deck = el("deck");
  const $deckLeft = el("deck-left");
  const $score = el("score");
  const $best = el("best");
  const $lives = el("lives");
  const $level = el("level");
  const $play = el<HTMLButtonElement>("btn-play");
  const $playLabel = el("play-label");
  const $bootMsg = el("boot-msg");
  const $homeBest = el("home-best");
  const $menuPicks = el("menu-picks");
  const $menuGrid = el("menu-grid");
  const $pauseSound = el<HTMLButtonElement>("btn-pause-sound");
  const $hudPause = el<HTMLButtonElement>("btn-hud-pause");
  const $hwPause = el<HTMLButtonElement>("btn-hw-pause");
  const $hwSound = el<HTMLButtonElement>("btn-hw-sound");
  const $board = el("board");
  const $boardMap = el("board-map");
  const $boardPrev = el<HTMLButtonElement>("board-prev");
  const $boardNext = el<HTMLButtonElement>("board-next");
  const $form = el<HTMLFormElement>("score-form");
  const $name = el<HTMLInputElement>("name");
  const $overTitle = el("over-title");
  const $overText = el("over-text");

  const $shipPrev = el<HTMLButtonElement>("ship-prev");
  const $shipNext = el<HTMLButtonElement>("ship-next");
  const $shipName = el("ship-name");
  const $shipRole = el("ship-role");
  const $stats = el("stats");
  const $stPower = el("st-power");
  const $stAgile = el("st-agile");
  const $stHull = el("st-hull");
  const $stBullet = el("st-bullet");
  const $pick = el<HTMLButtonElement>("btn-pick");
  const $levelsMapName = el("levels-map-name");
  const $levelsMapTag = el("levels-map-tag");
  const $levelGrid = el("level-grid");
  const $levelInfo = el("level-info");
  const $levelPlay = el<HTMLButtonElement>("btn-level-play");
  const $mapList = el("map-list");
  const $mapPlay = el<HTMLButtonElement>("btn-map-play");

  // ikon pixel
  el("play-icon").innerHTML = ICONS.play;
  $hudPause.innerHTML = ICONS.pause;
  $hwPause.innerHTML = ICONS.pause;
  document.querySelectorAll<HTMLElement>("[data-icon=back]").forEach((b) => (b.innerHTML = ICONS.back));

  // Tombol dikunci sampai game selesai dimuat, jadi tidak ada klik yang "hilang".
  $play.disabled = true;
  $levelPlay.disabled = true;
  $mapPlay.disabled = true;
  $playLabel.textContent = "MEMUAT…";

  const wasm = await loadWasm();
  const rng = new wasm.Rng(Date.now() >>> 0);
  const sfx = new Sfx(store.get(SOUND_KEY) === "off");

  // Cek tabrakan: tolak cepat dengan kotak sebelum memanggil wasm.
  // Menyeberang JS <-> wasm itu murah tapi bukan gratis; ratusan pasangan per frame terasa di HP lemah.
  const hit = (ax: number, ay: number, ar: number, bx: number, by: number, br: number): boolean => {
    const rr = ar + br;
    const dx = ax - bx;
    if (dx > rr || dx < -rr) return false;
    const dy = ay - by;
    if (dy > rr || dy < -rr) return false;
    return wasm.circles_hit(ax, ay, ar, bx, by, br);
  };

  // ---------- Canvas ----------
  const canvas = el<HTMLCanvasElement>("game");
  // alpha: false = peramban tidak perlu menyatukan kanvas dengan halaman di belakangnya
  const maybeCtx = canvas.getContext("2d", { alpha: false });
  if (!maybeCtx) throw new Error("Canvas tidak didukung");
  const ctx: CanvasRenderingContext2D = maybeCtx;

  const pvCanvas = el<HTMLCanvasElement>("ship-preview");
  const pvMaybe = pvCanvas.getContext("2d");
  if (!pvMaybe) throw new Error("Canvas tidak didukung");
  const pctx: CanvasRenderingContext2D = pvMaybe;

  // ---------- Pengaturan ----------
  const savedQ = store.get(QUALITY_KEY);
  let quality: QualitySetting = savedQ === "high" || savedQ === "low" ? savedQ : "auto";
  let autoTier: Tier = clamp(parseInt(store.get(AUTOTIER_KEY) ?? "1", 10) || 1, 0, 1) as Tier;
  let hand: "left" | "right" = store.get(HAND_KEY) === "right" ? "right" : "left";
  let deckMode: "auto" | "on" = store.get(DECK_KEY) === "on" ? "on" : "auto";

  function sizeCanvas(cv: HTMLCanvasElement, c: CanvasRenderingContext2D, w: number, h: number): void {
    cv.width = Math.round(w * fx.dpr);
    cv.height = Math.round(h * fx.dpr);
    c.setTransform(fx.dpr, 0, 0, fx.dpr, 0, 0);
    c.imageSmoothingEnabled = false; // sprite pixel harus tajam
  }

  function applyTier(): void {
    setTier(quality === "auto" ? autoTier : tierFor(quality));
    sizeCanvas(canvas, ctx, W, H);
    sizeCanvas(pvCanvas, pctx, PW, PH);
    setShown($scan, fx.tier === 2, "block");
    $stage.dataset.q = String(fx.tier);
  }

  const coarse = window.matchMedia("(pointer: coarse)");
  function applyDeck(): void {
    setShown($deck, deckMode === "on" || coarse.matches, "flex");
    $deckLeft.classList.toggle("flex-row-reverse", hand === "right");
  }
  coarse.addEventListener?.("change", applyDeck);

  applyTier();
  applyDeck();

  // ---------- State ----------
  let best = parseInt(store.get(BEST_KEY) ?? "0", 10) || 0;
  $best.textContent = String(best);
  $name.value = store.get(NAME_KEY) ?? "";

  let selShip = shipIndex(store.get(SHIP_KEY));
  if (!shipOpen(selShip)) selShip = 0; // kapal terkunci (mis. progres di-reset)
  let selMap = mapIndex(store.get(MAP_KEY));
  const prog = loadProgress(selMap);
  const progOf = (i: number): MapProgress => prog[MAPS[i].id] ?? { u: 1, c: false };
  if (selMap > 0 && !progOf(selMap - 1).c) selMap = 0; // map terkunci, balik ke map pertama
  let unlocked = progOf(selMap).u;
  let selLevel = clamp(parseInt(store.get(LEVEL_KEY) ?? "1", 10) || 1, 1, unlocked);
  let shipView = selShip; // kapal yang sedang dilihat di menu
  let boardMap = selMap; // map yang sedang dilihat di papan skor

  let state: GameState = "menu";
  let screen: "menu" | "game" = "menu";
  let menuView: View = "home";
  let score = 0;
  let lives = SHIPS[selShip].lives;
  let weapon = 1;
  let level = selLevel;
  let cfg = levelCfg(level);
  let levelScore = 0;
  let phase: Phase = "play";
  let clearTimer = 0;
  let enemies: Enemy[] = [];
  let bullets: Bullet[] = [];
  let eBullets: EnemyBullet[] = [];
  let powerups: PowerUp[] = [];
  let hazards: Hazard[] = [];
  let hazardTimer = 3;
  let slowT = 0; // sisa waktu kapal melambat (sinar beku)
  let shield = 0; // muatan perisai (maks 2)
  let chronoT = 0; // sisa waktu musuh melambat
  let magnetT = 0; // sisa waktu magnet aktif
  let particles: Particle[] = [];
  let floats: FloatText[] = [];
  let combo = 0;
  let comboTimer = 0;
  let spawnTimer = 0;
  let fireTimer = 0;
  let invuln = 0;
  let upFlash = 0; // sisa durasi efek naik senjata (detik)
  let shake = 0; // sisa getar layar (detik)
  let shaking = false;
  let elapsed = 0;
  let bgScroll = 0;
  let overT = 0; // lama layar game over sudah dianimasikan
  let last = performance.now();
  let submitted = false;

  let boss: Boss | null = null;
  let bossWarn = 0; // hitung mundur peringatan sebelum boss muncul
  let banner: Banner | null = null;

  const player = { x: W / 2, y: H - 70, r: 11, tx: W / 2, ty: H - 70 };
  const keys = { left: false, right: false, up: false, down: false };
  const pv = { t: 0, fireT: 0, bullets: [] as Bullet[] };
  const stick = new Joystick(el("stick-zone"), el("stick-knob"));

  // Partikel laut: titik kecil, makin lambat makin jauh dan makin redup.
  // Diurutkan menurut kecepatan supaya penggambaran mengelompok per warna.
  const stars: Star[] = [];
  for (let i = 0; i < 70; i++) {
    stars.push({
      x: rng.next_f32() * W,
      y: rng.next_f32() * H,
      speed: 14 + rng.next_f32() * 60,
      size: 0.7 + rng.next_f32() * 1.2,
    });
  }
  stars.sort((a, b) => a.speed - b.speed);

  const ship = (): ShipDef => SHIPS[selShip];
  const curMap = (): (typeof MAPS)[number] => MAPS[selMap];
  const progress = (): number => Math.min(levelScore / cfg.goal, 1);

  // ---------- Helper UI ----------
  // HUD hanya disentuh kalau nilainya berubah (menulis DOM tiap kill itu mahal di HP lemah).
  let hudScore = -1;
  let hudLives = -1;
  let hudMax = -1;
  let hudLevel = -1;
  function updateHud(): void {
    if (score !== hudScore) {
      hudScore = score;
      $score.textContent = String(score);
    }
    const max = ship().lives;
    if (lives !== hudLives || max !== hudMax) {
      hudLives = lives;
      hudMax = max;
      let h = "";
      for (let i = 0; i < max; i++) h += i < lives ? ICONS.heart : `<span class="opacity-25">${ICONS.heart}</span>`;
      $lives.innerHTML = h;
    }
    if (level !== hudLevel) {
      hudLevel = level;
      $level.textContent = String(level);
    }
  }

  function applyHudTheme(): void {
    const m = curMap();
    $app.style.setProperty("--hud-bg", m.hud.bg);
    $app.style.setProperty("--hud-accent", m.hud.accent);
  }

  function menuState(): MenuState {
    const s = ship();
    const m = curMap();
    return {
      ship: s.name,
      shipId: s.id,
      map: m.name,
      mapIndex: selMap,
      level: selLevel,
      levelCount: LEVEL_COUNT,
      best,
      sound: !sfx.muted,
    };
  }

  function renderHome(): void {
    const st = menuState();
    $homeBest.textContent = String(best).padStart(6, "0");
    updateSceneSub($scene, st.shipId);
    renderPicks($menuPicks, st);
    renderMenuGrid($menuGrid, st);
  }

  // Tombol pilihan (segmented) di Setelan
  function syncSettingsUi(): void {
    const vals: Record<string, string> = {
      sound: sfx.muted ? "off" : "on",
      quality,
      hand,
      deck: deckMode,
    };
    $menu.querySelectorAll<HTMLElement>("[data-setting]").forEach((g) => {
      const cur = vals[g.dataset.setting ?? ""];
      g.querySelectorAll<HTMLElement>("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.val === cur)));
    });
  }

  function syncSoundUi(): void {
    const on = !sfx.muted;
    $pauseSound.textContent = on ? "SUARA: ON" : "SUARA: OFF";
    $hwSound.innerHTML = on ? ICONS.sound : ICONS.mute;
    syncSettingsUi();
    if (menuView === "home") renderHome();
  }

  function toggleSound(): void {
    sfx.unlock();
    sfx.setMuted(!sfx.muted);
    store.set(SOUND_KEY, sfx.muted ? "off" : "on");
    syncSoundUi();
    if (!sfx.muted) sfx.pickup();
  }

  function renderBoard(rows: ScoreRow[]): void {
    $board.innerHTML = "";
    if (rows.length === 0) {
      const li = document.createElement("li");
      li.textContent = "Belum ada skor.";
      $board.appendChild(li);
      return;
    }
    const me = ($name.value || store.get(NAME_KEY) || "").trim().toLowerCase();
    for (const row of rows) {
      const li = document.createElement("li");
      li.textContent = `${row.name} · ${row.score}`;
      if (me && row.name.toLowerCase() === me) li.className = "font-bold text-sun";
      $board.appendChild(li);
    }
  }

  async function refreshBoard(): Promise<void> {
    const target = boardMap;
    $boardMap.textContent = MAPS[target].name.toUpperCase();
    $board.innerHTML = "";
    const loading = document.createElement("li");
    loading.textContent = "Memuat…";
    $board.appendChild(loading);
    const rows = await fetchScores(MAPS[target].id);
    if (target === boardMap) renderBoard(rows); // abaikan jawaban lama kalau map sudah diganti
  }

  function moveBoard(dir: number): void {
    boardMap = (boardMap + dir + MAPS.length) % MAPS.length;
    void refreshBoard();
  }

  function showBanner(text: string, sub: string, color: string, life = 2.4): void {
    banner = { text, sub, life, total: life, color };
  }

  // ---------- Menu: kapal ----------
  function bars(target: HTMLElement, value: number): void {
    let h = "";
    for (let i = 1; i <= 5; i++) {
      h += `<i class="block h-2.5 w-5 border-2 border-ink ${i <= value ? "bg-(--accent)" : "bg-deep"}"></i>`;
    }
    target.innerHTML = h;
  }

  // Kapal mitos terbuka setelah bos akhir map tertentu kalah (lihat unlock di ships.ts).
  function shipOpen(i: number): boolean {
    const u = SHIPS[i].unlock;
    return !u || prog[u]?.c === true;
  }

  function shipLockText(i: number): string {
    const m = MAPS.find((x) => x.id === SHIPS[i].unlock);
    return m ? `Kalahkan ${m.bossName} di ${m.name} untuk membuka.` : "";
  }

  function renderShip(): void {
    const s = SHIPS[shipView];
    $shipName.textContent = s.name;
    $shipRole.textContent = shipOpen(shipView)
      ? s.role + (s.perkText ? `. ${s.perkText}` : "")
      : shipLockText(shipView);
    bars($stPower, s.power);
    bars($stAgile, s.agile);
    bars($stHull, s.hull);
    $stBullet.textContent = s.bullet;
    $stats.style.setProperty("--accent", s.accent);
    const open = shipOpen(shipView);
    $pick.textContent = !open ? "TERKUNCI" : shipView === selShip ? "DIPAKAI" : "PILIH";
    $pick.disabled = !open || shipView === selShip;
    pv.t = 0;
    pv.fireT = 0;
    pv.bullets = [];
  }

  function moveShip(dir: number): void {
    shipView = (shipView + dir + SHIPS.length) % SHIPS.length;
    sfx.unlock();
    renderShip();
  }

  function pickShip(): void {
    if (!shipOpen(shipView)) return;
    selShip = shipView;
    store.set(SHIP_KEY, SHIPS[selShip].id);
    reset();
    showView("home");
  }

  // Pratinjau: kapal menembak terus, level senjata berganti tiap beberapa detik.
  function drawPreview(dt: number): void {
    const s = SHIPS[shipView];
    pv.t += dt;
    const lv = (Math.floor(pv.t / 2.2) % MAX_WEAPON) + 1;
    const py = PH - 76; // pusat kapal pratinjau (digambar 2x lebih besar)

    pctx.clearRect(0, 0, PW, PH);
    pv.fireT -= dt;
    if (pv.fireT <= 0) {
      pv.bullets.push(...buildShots(s, lv, PW / 2, py - 36, wasm.bullet_damage(lv)));
      pv.fireT = wasm.fire_interval(lv) * s.rate;
    }
    for (let i = pv.bullets.length - 1; i >= 0; i--) {
      const b = pv.bullets[i];
      stepBullet(b, dt, []);
      if (b.y < -20 || b.x < -20 || b.x > PW + 20 || b.age > 4) pv.bullets.splice(i, 1);
      else drawBullet(pctx, b);
    }
    drawShip(pctx, s.id, PW / 2, py + Math.sin(pv.t * 2) * 3, pv.t, lv, false, 2);

    pctx.fillStyle = "rgba(233, 255, 246, 0.9)";
    pctx.font = "8px 'Press Start 2P', ui-monospace, monospace";
    pctx.textAlign = "left";
    pctx.fillText(`SENJATA ${lv}`, 10, 18);
  }

  // ---------- Menu: level ----------
  const LV_BASE = "pixel-btn grid h-11 place-items-center font-pixel text-[10px]";
  const LEVEL_ROWS = [
    { label: "LEVEL 1-4: REGULER, MINI BOS DI 5", from: 1, to: 5 },
    { label: "LEVEL 6-9: LEBIH KUAT, MINI BOS DI 10", from: 6, to: 10 },
    { label: "LEVEL 11-14: ELIT, BOS DI 15", from: 11, to: 15 },
  ];

  const fmt = (n: number): string => String(n).replace(".", ",");

  function levelTierInfo(n: number, m: (typeof MAPS)[number]): { desc: string; icon?: string } {
    const [mb1, mb2] = m.miniBosses;
    if (n === 5) return { desc: `Mini bos 1: ${mb1.name}.`, icon: miniBossIcon(mb1.id, 2) };
    if (n === 10) return { desc: `Mini bos 2: ${mb2.name}.`, icon: miniBossIcon(mb2.id, 2) };
    if (n === 15) return { desc: `Bos akhir: ${m.bossName} (3 fase serangan).`, icon: bossIcon(m.bossId, 2) };
    if (n <= 4) return { desc: "Musuh reguler, belajar pola dasar map. Level 5 ada mini bos." };
    if (n <= 9) return { desc: "Musuh lebih kuat, pola serangan bervariasi. Level 10 ada mini bos." };
    return { desc: "Musuh elit (HP lebih besar, lebih sering menembak), tekanan naik tiap level. Level 15 bos akhir." };
  }

  function renderLevels(): void {
    const m = curMap();
    $levelsMapName.textContent = m.name.toUpperCase();
    $levelsMapTag.textContent = m.tag.toUpperCase();
    $levelsMapTag.style.background = m.tagColor;

    let h = "";
    for (const row of LEVEL_ROWS) {
      let cells = "";
      for (let i = row.from; i <= row.to; i++) {
        const isMini = i === 5 || i === 10;
        const isFinal = i === 15;
        const isSel = i === selLevel;
        const isOpen = i <= unlocked;
        const tone = isSel
          ? "bg-sun text-ink"
          : isOpen
            ? isMini || isFinal
              ? "bg-deep text-foam"
              : "bg-lagoon text-ink"
            : "bg-deep/75 text-foam/35";
        const edge = isMini && !isSel ? "border-[#ff9a3c]" : "";
        const content = isMini
          ? `<span class="${isOpen ? "" : "opacity-40"}">${miniSkullIcon(2)}</span>`
          : isFinal
            ? `<span class="${isOpen ? "" : "opacity-35 grayscale"}">${bossIcon(m.bossId, 1.6)}</span>`
            : `${i}`;
        cells +=
          `<button type="button" data-level="${i}" ${!isOpen ? "disabled" : ""} ` +
          `class="${LV_BASE} ${tone} ${edge}">${content}</button>`;
      }
      h +=
        `<div>` +
        `<div class="mb-1.5 font-pixel text-[6.5px] tracking-wide text-lagoon">${row.label}</div>` +
        `<div class="grid grid-cols-5 gap-2">${cells}</div>` +
        `</div>`;
    }
    $levelGrid.innerHTML = h;

    const info = levelTierInfo(selLevel, m);
    $levelInfo.innerHTML =
      `<div class="flex items-center gap-3">` +
      (info.icon ? `<div class="grid size-10 shrink-0 place-items-center border-2 border-ink bg-abyss/80">${info.icon}</div>` : "") +
      `<div class="min-w-0 flex-1">` +
      `<div class="font-pixel text-[8px] text-sun">LEVEL ${selLevel}</div>` +
      `<div class="mt-1 text-xs leading-snug text-foam/85">${info.desc}</div>` +
      `<div class="mt-1 text-[11px] leading-snug text-lagoon">${m.desc} · HP x${fmt(m.diff.hp)} · Cepat x${fmt(m.diff.speed)} · Tembak x${fmt(m.diff.shot)}</div>` +
      `</div></div>`;
  }

  function selectLevel(n: number): void {
    selLevel = clamp(n, 1, unlocked);
    store.set(LEVEL_KEY, String(selLevel));
    reset();
    renderLevels();
  }

  // ---------- Menu: map ----------
  // Map terbuka setelah bos akhir map sebelumnya dikalahkan (sesuai teks di kartu map).
  function isMapLocked(idx: number): boolean {
    return idx > 0 && !progOf(idx - 1).c;
  }

  function mapProgressCount(idx: number): number {
    return progOf(idx).u;
  }

  function buildMapCards(): void {
    $mapList.innerHTML = MAPS.map((m, i) => {
      const locked = isMapLocked(i);
      const prog = mapProgressCount(i);
      const segs = Array.from(
        { length: LEVEL_COUNT },
        (_, k) => `<i class="block h-1.5 ${k < prog ? "bg-kelp" : "bg-ink/70"}"></i>`,
      ).join("");
      const middle = locked
        ? `<span class="mt-1.5 block text-[10px] leading-snug text-foam/55">${m.unlockHint}</span>`
        : `<span class="mt-1 block text-[11px] leading-tight text-foam/85">Bos: ${m.bossName}</span>` +
          `<span class="mt-1.5 grid grid-cols-15 gap-[2px]">${segs}</span>`;
      const right = locked
        ? `<span class="grid size-11 shrink-0 place-items-center text-foam/45">${ICONS.lock}</span>`
        : `<span class="grid size-11 shrink-0 place-items-center">${bossIcon(m.bossId, 2)}</span>`;

      return (
        `<button type="button" data-map="${i}" ${locked ? "disabled" : ""} aria-pressed="false" ` +
        `class="pixel-btn group flex shrink-0 items-center gap-3 bg-deep/90 p-2 text-left transition-colors aria-pressed:border-sun aria-pressed:shadow-[0_0_0_2px_var(--color-sun),0_4px_0_var(--color-ink)]">` +
        `<canvas width="88" height="88" class="size-14 shrink-0 border-2 border-ink ${locked ? "opacity-50 grayscale" : ""}" data-thumb="${i}"></canvas>` +
        `<span class="min-w-0 flex-1">` +
        `<span class="block truncate font-pixel text-[9px] leading-snug text-foam">${m.name.toUpperCase()}</span>` +
        `<span class="mt-1 inline-block border-2 border-ink px-1.5 py-0.5 font-pixel text-[6px] text-ink" style="background:${m.tagColor}">${m.tag.toUpperCase()}</span>` +
        `${middle}</span>` +
        `${right}</button>`
      );
    }).join("");
    $mapList.querySelectorAll<HTMLCanvasElement>("canvas[data-thumb]").forEach((cv) => paintThumb(cv, MAPS[Number(cv.dataset.thumb)]));
  }

  function renderMaps(): void {
    buildMapCards();
    $mapList.querySelectorAll<HTMLElement>("button[data-map]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.map) === selMap)));
  }

  function selectMap(i: number): void {
    const n = clamp(i, 0, MAPS.length - 1);
    if (isMapLocked(n)) return;
    selMap = n;
    store.set(MAP_KEY, MAPS[selMap].id);
    unlocked = progOf(selMap).u;
    selLevel = clamp(selLevel, 1, unlocked);
    store.set(LEVEL_KEY, String(selLevel));
    reset();
    applyHudTheme();
    renderMaps();
  }

  // ---------- Pindah layar ----------
  function showView(v: View): void {
    if (v === "paused" || v === "over") {
      // di atas layar game
      screen = "game";
      setShown($menu, false, "block");
      setShown($overlay, true, "grid");
      $overlay.querySelectorAll<HTMLElement>("[data-v]").forEach((n) => setShown(n, n.dataset.v === v, "block"));
      return;
    }
    // layar menu penuh
    if (state !== "playing" && state !== "paused") state = "menu";
    if (v === "home" && (enemies.length > 0 || eBullets.length > 0 || boss)) reset();
    screen = "menu";
    menuView = v;
    clearShake();
    stick.release();
    setShown($overlay, false, "grid");
    setShown($menu, true, "block");
    $menu.querySelectorAll<HTMLElement>("[data-v]").forEach((n) => setShown(n, n.dataset.v === v, "flex"));
    if (v === "home") renderHome();
    if (v === "ships") {
      shipView = selShip;
      renderShip();
    }
    if (v === "levels") renderLevels();
    if (v === "maps") renderMaps();
    if (v === "scores") {
      boardMap = selMap;
      void refreshBoard();
    }
    if (v === "settings") syncSettingsUi();
  }

  function clearShake(): void {
    if (shaking) {
      canvas.style.transform = "";
      shaking = false;
    }
  }

  // ---------- Alur game ----------
  function reset(): void {
    score = 0;
    lives = ship().lives;
    weapon = 1;
    level = selLevel;
    cfg = levelCfg(level);
    levelScore = 0;
    phase = "play";
    clearTimer = 0;
    enemies = [];
    bullets = [];
    eBullets = [];
    powerups = [];
    hazards = [];
    hazardTimer = 3;
    slowT = 0;
    shield = 0;
    chronoT = 0;
    magnetT = 0;
    particles = [];
    floats = [];
    combo = 0;
    comboTimer = 0;
    boss = null;
    bossWarn = 0;
    banner = null;
    spawnTimer = 0.8;
    fireTimer = 0;
    invuln = 1;
    upFlash = 0;
    shake = 0;
    elapsed = 0;
    player.r = ship().hit;
    player.x = player.tx = W / 2;
    player.y = player.ty = H - 70;
    sfx.setIntense(false);
    sfx.setTrack(curMap().id);
    clearShake();
    updateHud();
  }

  function startLevel(n: number): void {
    level = n;
    cfg = levelCfg(n);
    levelScore = 0;
    phase = "play";
    spawnTimer = 1.2;
    hazards = [];
    hazardTimer = 3;
    showBanner(`LEVEL ${n}`, cfg.name, "#67e8f9", 2.2);
    updateHud();
  }

  function start(): void {
    (document.activeElement as HTMLElement | null)?.blur();
    sfx.unlock();
    reset();
    state = "playing";
    screen = "game";
    setShown($menu, false, "block");
    setShown($overlay, false, "grid");
    startLevel(selLevel);
    resetPerfWindow();
    last = performance.now();
    sfx.start();
    sfx.startMusic();
  }

  function pause(): void {
    if (state !== "playing") return;
    state = "paused";
    keys.left = keys.right = keys.up = keys.down = false;
    stick.release();
    clearShake();
    sfx.stopMusic();
    sfx.pause();
    showView("paused");
  }

  function resume(): void {
    state = "playing";
    invuln = Math.max(invuln, 1.2); // jeda napas sebelum musuh kembali berbahaya
    setShown($overlay, false, "grid");
    resetPerfWindow();
    last = performance.now();
    sfx.resume();
    sfx.startMusic();
  }

  function toMenu(): void {
    state = "menu";
    sfx.stopMusic();
    reset();
    showView("home");
  }

  function endGame(): void {
    state = "over";
    overT = 0;
    stick.release();
    sfx.stopMusic();
    sfx.over();
    const record = score > 0 && score > best;
    if (record) {
      best = score;
      $best.textContent = String(best);
      store.set(BEST_KEY, String(best));
    }
    submitted = false;
    $overTitle.textContent = "GAME OVER";
    $overText.textContent = record
      ? `Rekor baru: ${score} · Level ${level}`
      : `Skor ${score} · Rekor ${best} · Level ${level}`;
    setShown($form, score > 0, "flex");
    showView("over");
  }

  // ---------- Aksi dalam game ----------
  function burst(x: number, y: number, color: string, count = 10): void {
    // HP lemah: lebih sedikit percikan, dan jumlah total dibatasi
    const n = Math.min(Math.max(1, Math.round(count * fx.burstScale)), fx.maxParticles - particles.length);
    for (let i = 0; i < n; i++) {
      const a = rng.next_f32() * Math.PI * 2;
      const s = 40 + rng.next_f32() * 140;
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.5, color });
    }
  }

  function popup(x: number, y: number, text: string, color: string): void {
    floats.push({ x, y, text, life: 0.9, color });
  }

  // Tambah skor dengan pengali kombo, lalu perpanjang kombo.
  function award(basePoints: number, x: number, y: number, color: string): void {
    const mult = comboMultiplier(combo);
    const gained = basePoints * mult;
    score += gained;
    levelScore += gained;
    combo++;
    comboTimer = COMBO_WINDOW;
    popup(x, y - 14, mult > 1 ? `+${gained} x${mult}` : `+${gained}`, color);
  }

  function shoot(): void {
    const shots = buildShots(ship(), weapon, player.x, player.y, wasm.bullet_damage(weapon));
    for (const b of shots) bullets.push(b);
    sfx.shoot(weapon, shots[0]?.kind);
  }

  // Peluru musuh. angle diukur dari arah lurus ke bawah (0 = bawah).
  function spawnEBullet(x: number, y: number, angle: number, speed: number, r = 5): void {
    if (eBullets.length >= MAX_EBULLETS) return;
    eBullets.push({ x, y, vx: Math.sin(angle) * speed, vy: Math.cos(angle) * speed, r });
  }

  function aimAngle(sx: number, sy: number): number {
    return Math.atan2(player.x - sx, player.y - sy);
  }

  // ---------- Musuh biasa ----------
  function enemySpeed(): number {
    return Math.min((95 + (level - 1) * 6 + progress() * 25) * cfg.speed * curMap().diff.speed, 360);
  }

  function spawnInterval(): number {
    return cfg.interval * (1 - progress() * 0.15);
  }

  function makeEnemy(kind: number, x: number, y: number, vy?: number, vx = 0): Enemy {
    const def = ENEMIES[kind];
    // musuh makin tebal tiap 5 level (teri tetap sekali tembak)
    // lalu dikali pengali HP map (teri jadi dua tembakan di map terberat)
    const mult = curMap().diff.hp;
    const hp = kind > 0 ? Math.max(1, Math.round((def.hp + Math.floor((level - 1) / 5)) * mult)) : mult >= 2 ? 2 : 1;
    const e: Enemy = {
      kind,
      x,
      y,
      baseX: x,
      r: def.r,
      vy: vy ?? enemySpeed() * def.speed * (0.9 + rng.next_f32() * 0.2),
      vx,
      hp,
      maxHp: hp,
      phase: rng.next_f32() * Math.PI * 2,
      flash: 0,
      fireCd: 0.9,
      holdY: kind === 4 ? 50 + rng.next_f32() * 80 : 70 + rng.next_f32() * 70,
      dwell: 6 + rng.next_f32() * 2,
      mode: 0,
      timer: 0,
    };
    enemies.push(e);
    return e;
  }

  function spawnEnemy(): void {
    let kind = pickKind(cfg, rng.next_f32());
    // jangan sampai layar penuh penembak
    if (SHOOTER_KINDS.includes(kind)) {
      const n = enemies.filter((en) => SHOOTER_KINDS.includes(en.kind)).length;
      if (n >= cfg.shooters) kind = 0;
    }
    const r = ENEMIES[kind].r;
    const margin = r + 30;
    makeEnemy(kind, margin + rng.next_f32() * (W - margin * 2), -r);
  }

  // Formasi: sekelompok scout datang bersamaan dengan pola tertentu.
  function formationVy(): number {
    return enemySpeed() * 0.85;
  }

  function spawnV(): void {
    const cx = 100 + rng.next_f32() * (W - 200);
    const vy = formationVy();
    for (let i = -2; i <= 2; i++) makeEnemy(0, cx + i * 38, -13 - Math.abs(i) * 26, vy);
  }

  function spawnRow(): void {
    const vy = formationVy();
    const gap = Math.floor(rng.next_f32() * 6); // satu celah buat lewat
    for (let i = 0; i < 6; i++) {
      if (i === gap) continue;
      makeEnemy(0, 36 + i * ((W - 72) / 5), -13, vy);
    }
  }

  function spawnSnake(): void {
    const cx = 90 + rng.next_f32() * (W - 180);
    const vy = formationVy();
    for (let i = 0; i < 6; i++) makeEnemy(0, cx + Math.sin(i * 0.9) * 50, -13 - i * 34, vy);
  }

  function spawnSweep(): void {
    const fromLeft = rng.next_f32() < 0.5;
    const vy = enemySpeed() * 0.7;
    const vx = fromLeft ? 70 : -70;
    const x0 = fromLeft ? 30 : W - 30;
    for (let i = 0; i < 5; i++) makeEnemy(0, x0, -13 - i * 34, vy, vx);
  }

  function spawnWave(): void {
    if (rng.next_f32() < cfg.formation) {
      const pick = Math.floor(rng.next_f32() * 4);
      if (pick === 0) spawnV();
      else if (pick === 1) spawnRow();
      else if (pick === 2) spawnSnake();
      else spawnSweep();
      spawnTimer = spawnInterval() * 2.2; // formasi besar, jeda lebih panjang
    } else {
      spawnEnemy();
      spawnTimer = spawnInterval();
    }
  }

  // Penembak membidik posisi pemain. Cumi menembak tiga arah sekaligus.
  function fireEnemy(e: Enemy): void {
    const sx = e.x;
    const sy = e.y + e.r * 1.4;
    const base = aimAngle(sx, sy);
    const speed = Math.min((170 + (level - 1) * 10) * (1 + (curMap().diff.shot - 1) * 0.3), 340);
    if (e.kind === 5) {
      for (const o of [-0.35, 0, 0.35]) spawnEBullet(sx, sy, base + o, speed * 0.9, 4.5);
    } else {
      spawnEBullet(sx, sy, base, speed);
    }
    burst(sx, sy, ENEMIES[e.kind].color, 4);
    sfx.enemyShot();
  }

  // Ranjau pecah jadi cincin peluru saat ditembak hancur.
  function ranjauBlast(e: Enemy): void {
    const n = 8 + Math.floor(level / 5) * 2 + Math.round((curMap().diff.shot - 1) * 3);
    const turn = rng.next_f32() * Math.PI;
    for (let i = 0; i < n; i++) {
      spawnEBullet(e.x, e.y, (i / n) * Math.PI * 2 + turn, 115, 4.5);
    }
    burst(e.x, e.y, "#fb7185", 22);
    shake = Math.max(shake, 0.12);
  }

  // Senjata paling sering; sisanya langka. Perisai penuh tidak dijatuhkan lagi.
  function rollPowerKind(): PowerKind {
    const r = rng.next_f32();
    if (r < 0.55) return "gun";
    if (r < 0.75) return shield >= 2 ? "gun" : "shield";
    if (r < 0.88) return "slow";
    return "magnet";
  }

  function dropPowerUp(e: { kind: number; x: number; y: number }): void {
    const chance = ENEMIES[e.kind]?.drop ?? 0.12;
    if (rng.next_f32() < chance) {
      powerups.push({ x: e.x, y: e.y, r: 9, vy: 80, phase: rng.next_f32() * Math.PI * 2, kind: rollPowerKind() });
    }
  }

  // Mutiara meledak: musuh lain (dan bos) di sekitar titik kena ikut terluka.
  function splashHit(b: Bullet, skip: Enemy): void {
    const dmg = Math.max(1, Math.round(b.dmg * 0.6));
    burst(b.x, b.y, "#f0abfc", 14);
    for (let k = enemies.length - 1; k >= 0; k--) {
      const en = enemies[k];
      if (en === skip) continue;
      if (Math.hypot(en.x - b.x, en.y - b.y) > b.splash + en.r) continue;
      en.hp -= dmg;
      en.flash = 0.08;
      if (en.hp <= 0) killEnemy(en, k);
    }
    const bs = boss;
    if (bs && !bs.entering && Math.hypot(bs.x - b.x, bs.y - b.y) <= b.splash + bs.r) {
      bs.hp -= dmg;
      bs.flash = 0.06;
      if (bs.hp <= 0) killBoss(bs);
    }
  }

  function killEnemy(e: Enemy, idx: number): void {
    const def = ENEMIES[e.kind];
    award(def.points, e.x, e.y, def.color);
    burst(e.x, e.y, def.color, e.kind === 2 ? 28 : 12);
    sfx.explode(e.kind === 2 || e.kind === 6);
    dropPowerUp(e);
    enemies.splice(idx, 1);
    if (e.kind === 6) ranjauBlast(e);
    updateHud();
  }

  function hurtPlayer(): void {
    if (shield > 0) {
      shield--;
      invuln = 1;
      shake = 0.15;
      burst(player.x, player.y, "#7dd3fc", 16);
      popup(player.x, player.y - 24, shield > 0 ? "PERISAI!" : "PERISAI PECAH", "#7dd3fc");
      sfx.pickup();
      return;
    }
    lives--;
    combo = 0; // kena tembak memutus kombo
    comboTimer = 0;
    weapon = Math.max(1, weapon - 1);
    invuln = 1.6;
    shake = 0.3;
    burst(player.x, player.y, "#f43f5e", 18);
    sfx.hurt();
    vibrate(60);
    updateHud();
    if (lives <= 0) endGame();
  }

  // ---------- Level ----------
  function completeLevel(bossName?: string): void {
    phase = "clear";
    clearTimer = 3;
    const bonus = 50 * level;
    score += bonus;
    const mp = progOf(selMap);
    const firstClear = level >= LEVEL_COUNT && !mp.c;
    if (level + 1 > mp.u && level < LEVEL_COUNT) mp.u = level + 1;
    if (level >= LEVEL_COUNT) mp.c = true; // bos akhir map tumbang, map berikutnya terbuka
    prog[curMap().id] = mp;
    unlocked = mp.u;
    saveProgress(prog);
    for (const eb of eBullets) burst(eb.x, eb.y, "#fda4af", 2);
    eBullets = [];
    const gift = firstClear ? SHIPS.find((sh) => sh.unlock === curMap().id) : undefined;
    invuln = Math.max(invuln, 2);
    showBanner(
      `LEVEL ${level} SELESAI`,
      (bossName ? `${bossName} tumbang. Bonus +${bonus}` : `Bonus +${bonus}`) + (gift ? ` · Kapal baru: ${gift.name}` : ""),
      "#4ade80",
      3,
    );
    sfx.levelUp();
    updateHud();
  }

  // ---------- Boss ----------
  // 0 Anomali Ikan (level 5), 1 Anomali Marlin (10), 2 Anomali Kraken (15),
  // lalu berulang. Ikan dan marlin menyambar ke bawah setelah memberi tanda.
  // Nama bos mengikuti map (sama seperti di menu level). Gambar bos masih dipakai bersama.
  // Level 5/20/35.. = mini bos 1, 10/25.. = mini bos 2, 15/30.. = bos akhir.
  function bossTitle(n: number): string {
    const m = curMap();
    const k = bossKind(n);
    return k === 2 ? m.bossName : m.miniBosses[k].name;
  }

  function bossArtId(n: number): string {
    const m = curMap();
    const k = bossKind(n);
    return k === 2 ? m.bossId : m.miniBosses[k].id;
  }

  function spawnBoss(): void {
    const kind = bossKind(level);
    // bos di map yang lebih sulit sedikit lebih tebal (separuh dari pengali HP musuh biasa)
    // Diukur: dengan senjata penuh bos tumbang 16-43 detik, dengan senjata lemah 5-8x lebih lama.
    // Jadi HP bos ikut level senjata saat muncul supaya durasinya wajar untuk kedua keadaan.
    const weaponScale = [0.55, 0.8, 1.15, 1.6][Math.min(Math.max(weapon, 1), 4) - 1];
    const hp = Math.round(bossHp(level) * (1 + (curMap().diff.hp - 1) * 0.5) * weaponScale);
    boss = {
      x: W / 2,
      y: -70,
      r: kind === 2 ? 46 : 40,
      hp,
      maxHp: hp,
      phase: 1,
      t: 0,
      flash: 0,
      entering: true,
      fireCd: 1.6,
      ringCd: 3,
      minionCd: 4,
      ringTurn: 0,
      kind,
      title: bossTitle(level),
      art: bossArtId(level),
      mode: 0,
      modeT: 0,
      tx: W / 2,
      dashCd: BOSS_SCRIPTS[bossArtId(level)] ? 3.2 : kind === 1 ? 5 : 6,
      strikes: [],
      aux: 0,
      aux2: 2.5,
    };
    sfx.setIntense(true);
  }

  function bossAimed(b: Boss): void {
    const sy = b.y + b.r * 0.7;
    const base = aimAngle(b.x, sy);
    let offsets: number[];
    let speed: number;
    let r = 5.5;
    if (b.kind === 1) {
      // marlin: tembakan rapat dan cepat
      offsets = b.phase === 3 ? [-0.2, -0.07, 0.07, 0.2] : [-0.12, 0, 0.12];
      speed = 215 + b.phase * 20;
      r = 4.5;
    } else {
      offsets =
        b.phase === 2 ? [-0.45, -0.22, 0, 0.22, 0.45] : b.phase === 3 ? [-0.3, 0, 0.3] : [-0.22, 0, 0.22];
      speed = 175 + b.phase * 15 + (b.kind === 2 ? 10 : 0);
    }
    for (const o of offsets) spawnEBullet(b.x, sy, base + o, speed, r);
    sfx.bossShot();
  }

  function bossRing(b: Boss): void {
    const n = b.phase === 2 ? 12 : 16;
    b.ringTurn += 0.35;
    for (let i = 0; i < n; i++) {
      spawnEBullet(b.x, b.y + 20, (i / n) * Math.PI * 2 + b.ringTurn, 125, 4.5);
    }
    sfx.bossShot();
  }

  // Marlin: dinding peluru selebar layar dengan satu celah.
  function bossWall(b: Boss): void {
    const cols = 9;
    const gap = 1 + Math.floor(rng.next_f32() * (cols - 2));
    for (let i = 0; i < cols; i++) {
      if (i === gap || i === gap + 1) continue;
      spawnEBullet(18 + i * ((W - 36) / (cols - 1)), b.y + b.r, 0, 135 + b.phase * 10, 5);
    }
    sfx.bossShot();
  }

  const bossHost: BossHost = {
    W,
    H,
    player,
    rand: () => rng.next_f32(),
    bullet: (x, y, angle, speed, r) => spawnEBullet(x, y, angle, speed, r),
    minion: (kind, x, y) => {
      makeEnemy(kind, clamp(x, 20, W - 20), y);
    },
    shake: (s) => {
      shake = Math.max(shake, s);
    },
    warn: () => sfx.warning(),
    shot: () => sfx.bossShot(),
    pull: (x, y, speed, dt) => {
      const dx = x - player.tx;
      const dy = y - player.ty;
      const d = Math.hypot(dx, dy) || 1;
      player.tx += (dx / d) * speed * dt;
      player.ty += (dy / d) * speed * dt;
      clampTarget();
    },
  };

  function bossMinions(b: Boss): void {
    makeEnemy(4, clamp(b.x - 50, 20, W - 20), b.y + 30);
    makeEnemy(4, clamp(b.x + 50, 20, W - 20), b.y + 30);
  }

  // Ikan dan marlin: melayang, memberi tanda, menyambar, lalu kembali.
  function updateDasher(b: Boss, dt: number): void {
    const fish = b.kind === 0;
    if (b.mode === 0) {
      const sway = (b.phase === 3 ? 1.25 : 0.8) * (fish ? 1 : 1.25);
      const target = W / 2 + Math.sin(b.t * sway) * (W / 2 - 70);
      b.x += (target - b.x) * Math.min(1, dt * 6);
      b.y = 92 + Math.sin(b.t * 1.7) * 8;
      const ready = fish ? b.phase >= 2 : true;
      if (ready && b.dashCd <= 0) {
        b.mode = 1;
        b.modeT = fish ? 0.9 : 0.7;
        sfx.warning();
      }
      return;
    }
    if (b.mode === 1) {
      b.tx = clamp(player.x, 50, W - 50);
      b.x += clamp(b.tx - b.x, -240 * dt, 240 * dt);
      b.modeT -= dt;
      if (b.modeT <= 0) b.mode = 2;
      return;
    }
    if (b.mode === 2) {
      b.y += (fish ? 430 : 580) * dt;
      b.x += clamp(b.tx - b.x, -120 * dt, 120 * dt);
      if (b.y >= (fish ? 330 : 400)) {
        b.mode = 3;
        shake = Math.max(shake, 0.2);
        if (fish) bossRing(b);
      }
      return;
    }
    b.y -= 220 * dt;
    if (b.y <= 92) {
      b.y = 92;
      b.mode = 0;
      b.dashCd = fish ? (b.phase === 3 ? 5 : 7) : b.phase === 1 ? 6 : b.phase === 2 ? 4.5 : 3.2;
    }
  }

  function updateBoss(b: Boss, dt: number): void {
    b.t += dt;
    b.flash = Math.max(0, b.flash - dt);
    const ratio = b.hp / b.maxHp;
    const ph = ratio > 0.66 ? 1 : ratio > 0.33 ? 2 : 3;
    if (ph !== b.phase) {
      b.phase = ph;
      showBanner(ph === 2 ? "FASE 2" : "FASE 3", `${b.title} makin ganas!`, "#fb923c", 1.6);
      burst(b.x, b.y, "#fb923c", 30);
      shake = 0.35;
    }
    if (b.entering) {
      b.y += 70 * dt;
      if (b.y >= 92) {
        b.y = 92;
        b.entering = false;
      }
      return;
    }

    // bos dengan skrip sendiri (bosses.ts); sisanya memakai perilaku lama di bawah
    const script = BOSS_SCRIPTS[b.art];
    if (script) {
      script.update(b, dt, bossHost);
      for (let i = b.strikes.length - 1; i >= 0; i--) {
        if (!stepStrike(b.strikes[i], dt, W, player.x)) b.strikes.splice(i, 1);
      }
      return;
    }

    b.dashCd -= dt;
    if (b.kind === 2) {
      const sway = b.phase === 3 ? 1.35 : 0.9;
      b.x = W / 2 + Math.sin(b.t * sway) * (W / 2 - 70);
      b.y = 92 + Math.sin(b.t * 1.7) * 8;
    } else {
      updateDasher(b, dt);
    }
    if (b.mode !== 0) return; // saat menyambar tidak menembak

    b.fireCd -= dt;
    b.ringCd -= dt;
    if (b.fireCd <= 0) {
      bossAimed(b);
      const base = b.kind === 1 ? [1.05, 0.85, 0.65] : [1.4, 1.15, 0.85];
      b.fireCd = base[b.phase - 1];
    }
    if (b.kind === 0 && b.phase >= 2 && b.ringCd <= 0) {
      bossRing(b);
      b.ringCd = b.phase === 2 ? 3.4 : 2.7;
    } else if (b.kind === 1 && b.phase >= 2 && b.ringCd <= 0) {
      bossWall(b);
      b.ringCd = b.phase === 2 ? 4.2 : 3.2;
    } else if (b.kind === 2 && b.phase >= 2 && b.ringCd <= 0) {
      bossRing(b);
      b.ringCd = b.phase === 2 ? 3 : 2.3;
    }
    if (b.phase === 3 || (b.kind === 2 && b.phase >= 2)) {
      b.minionCd -= dt;
      if (b.minionCd <= 0) {
        bossMinions(b);
        b.minionCd = b.kind === 2 ? 4 : 5;
      }
    }
  }

  function killBoss(b: Boss): void {
    const name = b.title;
    boss = null;
    award(500, b.x, b.y, "#fbbf24");
    for (let i = 0; i < 6; i++) {
      burst(b.x + (rng.next_f32() - 0.5) * 80, b.y + (rng.next_f32() - 0.5) * 50, "#fbbf24", 24);
    }
    burst(b.x, b.y, "#ffffff", 30);
    // peluru yang tersisa berubah jadi percikan, jadi aman setelah menang
    for (const eb of eBullets) burst(eb.x, eb.y, "#fda4af", 2);
    eBullets = [];
    dropPowerUp({ kind: 2, x: b.x - 24, y: b.y });
    dropPowerUp({ kind: 2, x: b.x + 24, y: b.y });
    if (lives < ship().lives) {
      lives++;
      popup(player.x, player.y - 30, "+1 nyawa", "#4ade80");
      updateHud();
    }
    shake = 0.7;
    sfx.bossDie();
    sfx.setIntense(false);
    vibrate(150);
    completeLevel(name);
  }

  // ---------- Update ----------
  function clampTarget(): void {
    player.tx = clamp(player.tx, 24, W - 24);
    player.ty = clamp(player.ty, PLAYER_MIN_Y, PLAYER_MAX_Y);
  }

  function scrollStars(dt: number): void {
    const m = curMap();
    bgScroll = (bgScroll + m.scroll * dt) % H;
    for (const s of stars) {
      if (m.rise) {
        s.y -= s.speed * dt;
        if (s.y < -4) {
          s.y = H + 4;
          s.x = rng.next_f32() * W;
        }
      } else {
        s.y += s.speed * dt;
        if (s.y > H) {
          s.y = -4;
          s.x = rng.next_f32() * W;
        }
      }
    }
  }

  function decayEffects(dt: number): void {
    shake = Math.max(0, shake - dt);
    if (banner) {
      banner.life -= dt;
      if (banner.life <= 0) banner = null;
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.life -= dt;
      f.y -= 36 * dt;
      if (f.life <= 0) floats.splice(i, 1);
    }
  }

  // Dipakai saat di menu / game over: latar tetap hidup.
  function idle(dt: number): void {
    elapsed += dt;
    scrollStars(dt);
    decayEffects(dt);
  }

  function update(dt: number): void {
    elapsed += dt;
    slowT = Math.max(0, slowT - dt);
    chronoT = Math.max(0, chronoT - dt);
    magnetT = Math.max(0, magnetT - dt);
    const edt = chronoT > 0 ? dt * 0.5 : dt; // waktu musuh
    invuln = Math.max(0, invuln - dt);
    upFlash = Math.max(0, upFlash - dt);
    if (comboTimer > 0) {
      comboTimer -= dt;
      if (comboTimer <= 0) combo = 0;
    }

    // gerak kapal: keyboard menggeser target, lalu kapal menyusul halus
    const sh = ship();
    // joystick analog (-1..1) digabung dengan keyboard
    const dx = clamp((keys.right ? 1 : 0) - (keys.left ? 1 : 0) + stick.x, -1, 1);
    const dy = clamp((keys.down ? 1 : 0) - (keys.up ? 1 : 0) + stick.y, -1, 1);
    if (dx !== 0 || dy !== 0) {
      const k = sh.agility / 22;
      const slow = slowT > 0 ? 0.5 : 1;
      player.tx += dx * 340 * k * slow * dt;
      player.ty += dy * 300 * k * slow * dt;
      clampTarget();
    }
    // Samudra Es: kapal meluncur, menyusul target lebih lambat
    const follow = 1 - Math.exp(-dt * sh.agility * (curMap().trait === "ice" ? 0.33 : 1));
    player.x += (player.tx - player.x) * follow;
    player.y += (player.ty - player.y) * follow;

    scrollStars(dt);

    // tembak otomatis
    fireTimer -= dt;
    if (fireTimer <= 0) {
      shoot();
      fireTimer = wasm.fire_interval(weapon) * sh.rate;
    }

    // alur level
    if (phase === "play" && levelScore >= cfg.goal) {
      if (cfg.boss) {
        phase = "warn";
        bossWarn = 2.6;
        showBanner("PERINGATAN!", `${bossTitle(level)} datang`, "#f43f5e", 2.6);
        sfx.warning();
      } else {
        completeLevel();
      }
    }
    if (phase === "warn") {
      bossWarn -= dt;
      if (bossWarn <= 0) {
        spawnBoss();
        phase = "boss";
      }
    }
    if (phase === "clear") {
      clearTimer -= dt;
      if (clearTimer <= 0) startLevel(level + 1);
    }

    // munculin musuh
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      if (phase === "warn" || phase === "clear") {
        spawnTimer = 0.5; // tunggu boss / level berikutnya
      } else if (phase === "boss") {
        // selama boss, musuh biasa cuma sesekali
        if (enemies.length < 3) makeEnemy(0, 30 + rng.next_f32() * (W - 60), -13);
        spawnTimer = 2.4;
      } else {
        spawnWave();
      }
    }

    // rintangan ciri khas map (hanya muncul saat level biasa)
    const trait = curMap().trait;
    if (HAZARD_TRAITS.includes(trait)) {
      if (phase === "play") {
        hazardTimer -= dt;
        if (hazardTimer <= 0) {
          const hz = spawnHazard(trait, level, W, H, () => rng.next_f32(), player.x);
          if (hz) hazards.push(hz);
          hazardTimer = hazardInterval(trait, level);
        }
      }
      for (let i = hazards.length - 1; i >= 0; i--) {
        if (!stepHazard(hazards[i], edt, W, H)) hazards.splice(i, 1);
      }
    }

    // gerak peluru (rudal pelacak butuh daftar sasaran)
    const targets: { x: number; y: number }[] =
      sh.id === "siluman" ? [...enemies, ...(boss ? [boss] : [])] : [];
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      stepBullet(b, dt, targets);
      if (b.y < -30 || b.x < -20 || b.x > W + 20 || b.age > 5) {
        bullets.splice(i, 1);
        continue;
      }
      // dinding karang dan puing menahan peluru
      if (hazards.some((hz) => hz.solid && hazardActive(hz) && hitsCircle(hz, b.x, b.y, b.r))) {
        burst(b.x, b.y, "#ffd2a1", 3);
        bullets.splice(i, 1);
      }
    }

    // gerak musuh
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.flash = Math.max(0, e.flash - edt);
      if (e.kind === 3 || e.kind === 5) {
        // turun sampai holdY, bertahan sambil menembak, lalu pergi
        if (e.y < e.holdY) {
          e.y += e.vy * edt;
        } else if (e.dwell > 0) {
          e.dwell -= edt;
          e.x = e.baseX + Math.sin(elapsed * 1.4 + e.phase) * 36;
          e.x = Math.max(e.r, Math.min(W - e.r, e.x));
          e.fireCd -= edt;
          if (e.fireCd <= 0) {
            fireEnemy(e);
            const shot = curMap().diff.shot;
            e.fireCd =
              (e.kind === 5
                ? Math.max(1.2, 2.1 - (level - 1) * 0.06)
                : Math.max(0.8, 1.6 - (level - 1) * 0.05)) / shot;
          }
        } else {
          e.y += 150 * edt;
        }
      } else if (e.kind === 4) {
        // barakuda: mendekat, membidik, lalu menyambar lurus
        if (e.mode === 0) {
          e.y += e.vy * 1.4 * edt;
          if (e.y >= e.holdY) {
            e.mode = 1;
            e.timer = Math.max(0.45, 0.7 - level * 0.015);
          }
        } else if (e.mode === 1) {
          e.timer -= edt;
          if (e.timer <= 0) {
            const a = aimAngle(e.x, e.y);
            const sp = 340 + level * 6;
            e.vx = Math.sin(a) * sp;
            e.vy = Math.cos(a) * sp;
            e.mode = 2;
          }
        } else {
          e.x += e.vx * edt;
          e.y += e.vy * edt;
        }
      } else {
        e.y += e.vy * edt;
        e.x += e.vx * edt;
      }
      if (e.kind === 1) {
        e.x = e.baseX + Math.sin(elapsed * 2.2 + e.phase) * 50;
        e.x = Math.max(e.r, Math.min(W - e.r, e.x));
      }
      if (e.y - e.r * 2 > H || e.x < -50 || e.x > W + 50) enemies.splice(i, 1);
    }

    if (boss) updateBoss(boss, edt);

    // peluru kena boss / musuh
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      let removed = false;

      const bs = boss;
      if (bs && !b.hits.includes(bs) && hit(b.x, b.y, b.r, bs.x, bs.y, bs.r)) {
        bs.hp -= b.dmg;
        bs.flash = 0.06;
        sfx.hit();
        if (b.pierce > 0) {
          b.pierce--;
          b.hits.push(bs);
        } else {
          bullets.splice(i, 1);
          removed = true;
        }
        if (bs.hp <= 0) killBoss(bs);
        if (removed) continue;
      }

      for (let j = enemies.length - 1; j >= 0; j--) {
        const e = enemies[j];
        if (b.hits.includes(e)) continue;
        if (!hit(b.x, b.y, b.r, e.x, e.y, e.r)) continue;

        e.hp -= b.dmg;
        e.flash = 0.08;
        sfx.hit();
        const pierced = b.pierce > 0;
        if (pierced) {
          b.pierce--;
          b.hits.push(e);
        } else {
          bullets.splice(i, 1);
        }
        if (e.hp <= 0) killEnemy(e, j);
        if (b.splash > 0) splashHit(b, e);
        if (!pierced) break;
      }
    }

    // musuh nabrak kapal
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      if (invuln > 0) break;
      if (hit(player.x, player.y, player.r, e.x, e.y, e.r * 0.8)) {
        burst(e.x, e.y, ENEMIES[e.kind].color, 14);
        enemies.splice(i, 1);
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // rintangan map kena kapal
    if (invuln <= 0) {
      for (let i = hazards.length - 1; i >= 0; i--) {
        const hz = hazards[i];
        if (!hazardActive(hz) || !hitsCircle(hz, player.x, player.y, player.r * 0.8)) continue;
        if (hz.kind === "lava" && ship().perk === "lava") continue; // Naga Laut kebal lava
        burst(player.x, player.y, hz.kind === "lava" ? "#ff6b5b" : "#ffd2a1", 12);
        if (hz.kind === "debris") hazards.splice(i, 1);
        hurtPlayer();
        if (lives <= 0) return;
        break;
      }
    }

    // boss nabrak kapal
    if (boss && !boss.entering && invuln <= 0) {
      const touch = hit(player.x, player.y, player.r, boss.x, boss.y, boss.r * 0.8);
      if (touch) {
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // tentakel / kolom cahaya bos
    if (boss) {
      for (const s of boss.strikes) {
        if (!strikeActive(s) || !strikeHits(s, player.x, player.y, player.r * 0.8)) continue;
        if (s.effect === "slow") {
          slowT = 2.5;
          continue;
        }
        if (invuln > 0) continue;
        burst(player.x, player.y, s.color, 12);
        hurtPlayer();
        if (lives <= 0) return;
        break;
      }
    }

    // peluru musuh
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const b = eBullets[i];
      b.x += b.vx * edt;
      b.y += b.vy * edt;
      if (b.y > H + 20 || b.y < -30 || b.x < -20 || b.x > W + 20) {
        eBullets.splice(i, 1);
        continue;
      }
      if (invuln <= 0 && hit(player.x, player.y, player.r * 0.8, b.x, b.y, b.r)) {
        burst(b.x, b.y, "#f87171", 10);
        eBullets.splice(i, 1);
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // power-up
    for (let i = powerups.length - 1; i >= 0; i--) {
      const p = powerups[i];
      if (magnetT > 0) {
        const mx = player.x - p.x;
        const my = player.y - p.y;
        const md = Math.hypot(mx, my);
        if (md < 170 && md > 1) {
          p.x += (mx / md) * 260 * dt;
          p.y += (my / md) * 260 * dt;
        }
      }
      p.y += p.vy * dt;
      if (hit(player.x, player.y, player.r + 8, p.x, p.y, p.r)) {
        if (p.kind === "shield") {
          shield = Math.min(2, shield + 1);
          popup(p.x, p.y - 12, "PERISAI", "#7dd3fc");
          sfx.levelUp();
        } else if (p.kind === "slow") {
          chronoT = 5;
          popup(p.x, p.y - 12, "WAKTU LAMBAT", "#c4b5fd");
          sfx.levelUp();
        } else if (p.kind === "magnet") {
          magnetT = 8;
          popup(p.x, p.y - 12, "MAGNET", "#fb923c");
          sfx.levelUp();
        } else if (weapon < MAX_WEAPON) {
          weapon++;
          upFlash = 0.8;
          sfx.levelUp();
        } else {
          score += 25;
          popup(p.x, p.y - 12, "+25", "#bef264");
          sfx.pickup();
        }
        burst(p.x, p.y, POWER_COLOR[p.kind] ?? levelColor(weapon), 14);
        powerups.splice(i, 1);
        updateHud();
      } else if (p.y - p.r > H) {
        powerups.splice(i, 1);
      }
    }

    decayEffects(dt);
  }

  // ---------- Gambar ----------
  function draw(): void {
    const m = curMap();
    // Latar sudah menutup seluruh kanvas, jadi tidak perlu clearRect.
    drawBackground(ctx, W, H, m, bgScroll);
    drawStars(ctx, stars, m.dot, fx.stars);
    if (hazards.length) drawHazards(ctx, hazards, elapsed, H);
    for (const p of powerups) drawPowerUp(ctx, p, elapsed);
    for (const e of enemies) drawEnemy(ctx, e, elapsed);
    if (boss) drawBoss(ctx, boss, elapsed);
    // percikan di bawah peluru, supaya peluru selalu paling jelas
    drawParticles(ctx, particles);
    for (const b of bullets) drawBullet(ctx, b);
    // Palung Gelap: hanya sekitar kapal yang terlihat (peluru musuh tetap kelihatan)
    // (dan fase 2 Pemakan Cahaya: layar ikut gelap)
    if ((m.trait === "dark" && phase === "play") || (boss?.art === "pemakan_cahaya" && boss.phase === 2)) {
      drawDarkness(ctx, W, H, player.x, player.y, ship().perk === "light" ? 270 : 150);
    }
    // serangan bertanda peringatan harus tetap terlihat di tengah gelap
    if (boss && boss.strikes.length) drawStrikes(ctx, boss.strikes, elapsed, W);
    for (const b of eBullets) drawEnemyBullet(ctx, b, elapsed);

    const ghost = invuln > 0 && Math.floor(elapsed * 16) % 2 === 0;
    drawShip(ctx, ship().id, player.x, player.y, elapsed, weapon, ghost);
    if (slowT > 0) {
      ctx.strokeStyle = "rgba(127,212,255,0.85)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(player.x, player.y, player.r + 8 + Math.sin(elapsed * 14) * 1.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (shield > 0) drawShieldRing(ctx, player.x, player.y, player.r + 10, shield, elapsed);
    if (magnetT > 0) drawMagnetField(ctx, player.x, player.y, elapsed);
    if (upFlash > 0) drawLevelUp(ctx, player.x, player.y, 1 - upFlash / 0.8, weapon);
    drawFloatTexts(ctx, floats);

    if (state === "playing" || state === "paused") {
      const ratio = phase === "play" ? progress() : 1;
      drawLevelBar(ctx, W, ratio, phase === "boss" || phase === "warn" ? "#f43f5e" : "#67e8f9");
      drawWeaponPips(ctx, H, weapon);
      drawEffectHud(ctx, W, H, shield, chronoT, magnetT);
    }
    drawCombo(ctx, W, combo, comboMultiplier(combo), comboTimer / COMBO_WINDOW);
    if (boss) drawBossBar(ctx, boss);
    if (banner) drawBanner(ctx, W, H, banner);

    // Getar layar lewat CSS transform (digerakkan GPU), bukan translate di kanvas.
    if (shake > 0) {
      const mag = Math.min(shake, 0.5) * 14;
      canvas.style.transform = `translate3d(${((Math.random() - 0.5) * mag).toFixed(1)}px, ${((Math.random() - 0.5) * mag).toFixed(1)}px, 0)`;
      shaking = true;
    } else {
      clearShake();
    }
  }

  // ---------- Kualitas otomatis ----------
  // Pantau rata-rata waktu frame; kalau terus lambat, turunkan satu tingkat dan
  // ingat pilihannya, jadi HP yang lemah langsung mulai di tingkat yang pas.
  let ftSum = 0;
  let ftN = 0;
  let ftSkip = 0;
  let slowWindows = 0;
  function resetPerfWindow(): void {
    ftSum = 0;
    ftN = 0;
    ftSkip = 45; // abaikan frame awal (pembuatan sprite dan latar)
    slowWindows = 0;
  }
  function watchPerf(rawDt: number): void {
    if (quality !== "auto" || fx.tier === 0) return;
    if (ftSkip > 0) {
      ftSkip--;
      return;
    }
    if (rawDt > 0.25) return; // tab sempat tertidur, bukan tanda HP lemah
    ftSum += rawDt;
    if (++ftN < 100) return;
    slowWindows = ftSum / ftN > 0.0245 ? slowWindows + 1 : 0; // di bawah ~40 fps
    ftSum = 0;
    ftN = 0;
    if (slowWindows >= 2) {
      autoTier = (fx.tier - 1) as Tier;
      store.set(AUTOTIER_KEY, String(autoTier));
      applyTier();
      slowWindows = 0;
      ftSkip = 45;
    }
  }

  // Satu loop untuk semua keadaan. Saat menu terbuka, kanvas game tidak digambar sama sekali.
  function frame(now: number): void {
    requestAnimationFrame(frame);
    const rawDt = (now - last) / 1000;
    last = now;
    const dt = Math.min(rawDt, 0.05);

    if (screen === "menu") {
      if (menuView === "ships") drawPreview(dt);
      return;
    }
    if (state === "playing") {
      update(dt);
      draw();
      watchPerf(rawDt);
    } else if (state === "over" && overT < 1.6) {
      // animasi ledakan sebentar, lalu berhenti (kanvas tetap menampilkan frame terakhir)
      overT += dt;
      idle(dt);
      draw();
    }
  }

  // ---------- Input: mouse (desktop) ----------
  function toLogical(e: PointerEvent): { x: number; y: number } {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * W,
      y: ((e.clientY - r.top) / r.height) * H,
    };
  }

  // Mouse: kapal mengikuti kursor. Sentuh langsung ke layar hanya dipakai kalau
  // panel kontrol sedang disembunyikan (geser relatif, jari tidak lompat).
  let drag: { id: number; sx: number; sy: number; tx0: number; ty0: number } | null = null;

  canvas.addEventListener("pointerdown", (e) => {
    sfx.unlock();
    if (state !== "playing") return;
    const p = toLogical(e);
    if (e.pointerType === "mouse") {
      player.tx = p.x;
      player.ty = p.y - 28;
      clampTarget();
      return;
    }
    if (!$deck.classList.contains("hidden")) return; // joystick yang dipakai
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* pointer sudah hilang, abaikan */
    }
    drag = { id: e.pointerId, sx: p.x, sy: p.y, tx0: player.tx, ty0: player.ty };
  });

  canvas.addEventListener("pointermove", (e) => {
    if (state !== "playing") return;
    if (e.pointerType === "mouse") {
      const p = toLogical(e);
      player.tx = p.x;
      player.ty = p.y - 28;
      clampTarget();
      return;
    }
    if (!drag || drag.id !== e.pointerId) return;
    const p = toLogical(e);
    player.tx = drag.tx0 + (p.x - drag.sx) * TOUCH_SENS;
    player.ty = drag.ty0 + (p.y - drag.sy) * TOUCH_SENS;
    clampTarget();
  });

  const endDrag = (e: PointerEvent): void => {
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  // ---------- Input: keyboard ----------
  const KEY_MAP: Record<string, keyof typeof keys> = {
    ArrowLeft: "left",
    a: "left",
    A: "left",
    ArrowRight: "right",
    d: "right",
    D: "right",
    ArrowUp: "up",
    w: "up",
    W: "up",
    ArrowDown: "down",
    s: "down",
    S: "down",
  };

  window.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement) return;

    // menu kapal: panah kiri/kanan ganti kapal
    if (screen === "menu" && menuView === "ships") {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        moveShip(-1);
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        moveShip(1);
        return;
      }
    }

    const dir = KEY_MAP[e.key];
    if (dir) {
      keys[dir] = true;
      if (e.key.startsWith("Arrow")) e.preventDefault();
      return;
    }
    if (e.key === "Escape" || e.key === "p" || e.key === "P") {
      e.preventDefault();
      if (state === "playing") pause();
      else if (state === "paused") resume();
      else if (screen === "menu" && menuView !== "home") showView("home");
      return;
    }
    if (e.key === "m" || e.key === "M") {
      toggleSound();
      return;
    }
    if ((e.key === " " || e.key === "Enter") && state !== "playing") {
      if (e.target instanceof HTMLButtonElement) return; // biarkan tombol bekerja sendiri
      e.preventDefault();
      onPrimary();
    }
  });

  // Fokus jendela hilang saat tombol ditekan: lepas semua tombol supaya kapal tidak jalan sendiri.
  window.addEventListener("blur", () => {
    keys.left = keys.right = keys.up = keys.down = false;
  });

  window.addEventListener("keyup", (e) => {
    const dir = KEY_MAP[e.key];
    if (dir) keys[dir] = false;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  // Browser baru boleh memutar audio setelah ada sentuhan pertama.
  document.addEventListener("pointerdown", () => sfx.unlock(), { passive: true });

  // Cegah pinch-zoom bawaan Safari iOS di dalam game.
  for (const evt of ["gesturestart", "gesturechange", "gestureend"]) {
    document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  }

  // ---------- Input: menu ----------
  function onPrimary(): void {
    if (state === "playing") return;
    if (state === "paused") resume();
    else if (screen === "menu" && menuView === "ships") {
      if (shipView !== selShip) pickShip();
    } else if (screen === "menu" && (menuView === "scores" || menuView === "settings")) {
      return; // Spasi/Enter tidak memulai game dari layar ini
    } else start();
  }

  $play.addEventListener("click", start);
  $levelPlay.addEventListener("click", () => {
    selectLevel(selLevel);
    start();
  });
  $mapPlay.addEventListener("click", start);
  el("btn-resume").addEventListener("click", resume);
  el("btn-quit").addEventListener("click", toMenu);
  el("btn-retry").addEventListener("click", start);
  el("btn-menu").addEventListener("click", toMenu);
  el("btn-over-board").addEventListener("click", () => showView("scores"));
  $pauseSound.addEventListener("click", toggleSound);
  $hwSound.addEventListener("click", toggleSound);
  $hwPause.addEventListener("click", pause);
  $hudPause.addEventListener("click", pause);
  $shipPrev.addEventListener("click", () => moveShip(-1));
  $shipNext.addEventListener("click", () => moveShip(1));
  $pick.addEventListener("click", pickShip);
  $boardPrev.addEventListener("click", () => moveBoard(-1));
  $boardNext.addEventListener("click", () => moveBoard(1));

  $levelGrid.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest("button");
    if (!b || b.disabled) return;
    selectLevel(parseInt(b.dataset.level ?? "1", 10));
  });

  $mapList.addEventListener("click", (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLElement>("button[data-map]");
    if (b) selectMap(Number(b.dataset.map));
  });

  // Satu pendengar untuk seluruh menu: tombol data-go pindah layar, data-act aksi langsung.
  $menu.addEventListener("click", (ev) => {
    const target = ev.target as HTMLElement;
    const go = target.closest<HTMLElement>("[data-go]");
    if (go) {
      showView(go.dataset.go as View);
      return;
    }
    const act = target.closest<HTMLElement>("[data-act]");
    if (act?.dataset.act === "sound") {
      toggleSound();
      return;
    }
    // tombol pilihan di Setelan
    const seg = target.closest<HTMLElement>("[data-setting] button");
    const group = seg?.parentElement?.dataset.setting;
    if (!seg || !group) return;
    const val = seg.dataset.val;
    if (group === "sound") {
      if ((val === "off") !== sfx.muted) toggleSound();
    } else if (group === "quality" && (val === "auto" || val === "high" || val === "low")) {
      quality = val;
      store.set(QUALITY_KEY, val);
      applyTier();
    } else if (group === "hand" && (val === "left" || val === "right")) {
      hand = val;
      store.set(HAND_KEY, val);
      applyDeck();
    } else if (group === "deck" && (val === "auto" || val === "on")) {
      deckMode = val;
      store.set(DECK_KEY, val);
      applyDeck();
    }
    syncSettingsUi();
  });

  // ketuk di luar kartu jeda untuk lanjut
  $overlay.addEventListener("click", (ev) => {
    if (state === "paused" && ev.target === $overlay) resume();
  });

  $form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (submitted) return;
    const name = $name.value.trim();
    if (!name) return;

    submitted = true;
    store.set(NAME_KEY, name);
    const ok = await submitScore(name, score, curMap().id);
    if (ok) {
      $overText.textContent = "Skor terkirim.";
      setShown($form, false, "flex");
    } else {
      $overText.textContent = "Gagal kirim, coba lagi.";
      submitted = false;
    }
    boardMap = selMap;
    await refreshBoard();
  });

  // ---------- Mulai ----------
  applyHudTheme();
  reset();
  syncSoundUi();
  showView("home");
  $play.disabled = false;
  $levelPlay.disabled = false;
  $mapPlay.disabled = false;
  $playLabel.textContent = "MULAI";
  void refreshBoard();
  last = performance.now();
  requestAnimationFrame(frame);
}

main().catch((err) => {
  console.error(err);
  const msg = document.getElementById("boot-msg");
  if (msg) {
    msg.textContent = "Gagal memuat game. Muat ulang halaman.";
    msg.classList.remove("hidden");
  }
  const btn = document.getElementById("btn-play") as HTMLButtonElement | null;
  const label = document.getElementById("play-label");
  if (btn) {
    btn.disabled = false;
    if (label) label.textContent = "MUAT ULANG";
    btn.onclick = () => location.reload();
  }
});
