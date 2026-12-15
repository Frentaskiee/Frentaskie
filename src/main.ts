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
import { ICONS, buildScene, renderMenuGrid, renderPicks, shipPortrait } from "./menu.js";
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
  buildScene(el("scene"));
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
  const $homeShip = el<HTMLImageElement>("home-ship");
  const $homeBest = el("home-best");
  const $menuPicks = el("menu-picks");
  const $menuGrid = el("menu-grid");
  const $pauseSound = el<HTMLButtonElement>("btn-pause-sound");
  const $hudPause = el<HTMLButtonElement>("btn-hud-pause");
  const $hwPause = el<HTMLButtonElement>("btn-hw-pause");
  const $hwSound = el<HTMLButtonElement>("btn-hw-sound");
  const $board = el("board");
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
  let selMap = mapIndex(store.get(MAP_KEY));
  let unlocked = clamp(parseInt(store.get(UNLOCK_KEY) ?? "1", 10) || 1, 1, LEVEL_COUNT);
  let selLevel = clamp(parseInt(store.get(LEVEL_KEY) ?? "1", 10) || 1, 1, unlocked);
  let shipView = selShip; // kapal yang sedang dilihat di menu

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

  function menuState(): MenuState {
    const s = ship();
    const m = curMap();
    return {
      ship: s.name,
      shipId: s.id,
      shipRole: s.role,
      map: m.name,
      mapTag: m.tag,
      mapSea: m.sea,
      level: selLevel,
      levelName: levelCfg(selLevel).name,
      best,
      sound: !sfx.muted,
    };
  }

  function renderHome(): void {
    const st = menuState();
    $homeBest.textContent = String(best).padStart(6, "0");
    if ($homeShip.dataset.ship !== st.shipId) {
      $homeShip.dataset.ship = st.shipId;
      $homeShip.src = shipPortrait(st.shipId);
    }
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
    renderBoard(await fetchScores());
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

  function renderShip(): void {
    const s = SHIPS[shipView];
    $shipName.textContent = s.name;
    $shipRole.textContent = s.role;
    bars($stPower, s.power);
    bars($stAgile, s.agile);
    bars($stHull, s.hull);
    $stBullet.textContent = s.bullet;
    $stats.style.setProperty("--accent", s.accent);
    $pick.textContent = shipView === selShip ? "DIPAKAI" : "PILIH";
    $pick.disabled = shipView === selShip;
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
    const py = PH - 30;

    pctx.clearRect(0, 0, PW, PH);
    pv.fireT -= dt;
    if (pv.fireT <= 0) {
      pv.bullets.push(...buildShots(s, lv, PW / 2, py, wasm.bullet_damage(lv)));
      pv.fireT = wasm.fire_interval(lv) * s.rate;
    }
    for (let i = pv.bullets.length - 1; i >= 0; i--) {
      const b = pv.bullets[i];
      stepBullet(b, dt, []);
      if (b.y < -20 || b.x < -20 || b.x > PW + 20 || b.age > 4) pv.bullets.splice(i, 1);
      else drawBullet(pctx, b);
    }
    drawShip(pctx, s.id, PW / 2, py + Math.sin(pv.t * 2) * 3, pv.t, lv, false);

    pctx.fillStyle = "rgba(233, 255, 246, 0.9)";
    pctx.font = "8px 'Press Start 2P', ui-monospace, monospace";
    pctx.textAlign = "left";
    pctx.fillText(`SENJATA ${lv}`, 10, 18);
  }

  // ---------- Menu: level ----------
  const LV_BASE = "pixel-btn relative py-2.5 font-pixel text-[10px] after:absolute after:right-1 after:top-1 after:size-1.5";
  function renderLevels(): void {
    let h = "";
    for (let i = 1; i <= LEVEL_COUNT; i++) {
      const boss = levelCfg(i).boss;
      h +=
        `<button type="button" data-level="${i}" ${i > unlocked ? "disabled" : ""} ` +
        `class="${LV_BASE} ${i === selLevel ? "bg-sun text-ink" : "bg-deep text-foam"} ${boss ? "after:bg-coral" : ""}">${i}</button>`;
    }
    $levelGrid.innerHTML = h;
    const c = levelCfg(selLevel);
    $levelInfo.textContent = `Level ${selLevel} · ${c.name}${c.boss ? " · Bos" : ""}`;
  }

  function selectLevel(n: number): void {
    selLevel = clamp(n, 1, unlocked);
    store.set(LEVEL_KEY, String(selLevel));
    reset();
    renderLevels();
  }

  // ---------- Menu: map ----------
  let mapsBuilt = false;
  function buildMapCards(): void {
    mapsBuilt = true;
    $mapList.innerHTML = MAPS.map(
      (m, i) =>
        `<button type="button" data-map="${i}" aria-pressed="false" class="pixel-btn group flex shrink-0 items-center gap-3 bg-deep p-2 text-left aria-pressed:bg-sun aria-pressed:text-ink">` +
        `<canvas width="112" height="176" class="h-[88px] w-14 shrink-0 border-4 border-ink" data-thumb="${i}"></canvas>` +
        `<span class="min-w-0 flex-1"><span class="block font-pixel text-[10px] leading-snug">${m.name}</span>` +
        `<span class="mt-1.5 block text-[11px] leading-snug opacity-75">${m.desc}</span>` +
        `<span class="mt-2 inline-block border-2 border-ink bg-ink/40 px-1.5 py-0.5 font-pixel text-[7px] group-aria-pressed:bg-ink group-aria-pressed:text-sun">${m.tag.toUpperCase()}</span></span>` +
        `<span class="hidden font-pixel text-[8px] group-aria-pressed:block">DIPILIH</span></button>`,
    ).join("");
    $mapList.querySelectorAll<HTMLCanvasElement>("canvas[data-thumb]").forEach((cv) => paintThumb(cv, MAPS[Number(cv.dataset.thumb)]));
  }

  function renderMaps(): void {
    if (!mapsBuilt) buildMapCards();
    $mapList.querySelectorAll<HTMLElement>("button[data-map]").forEach((b) => b.setAttribute("aria-pressed", String(Number(b.dataset.map) === selMap)));
  }

  function selectMap(i: number): void {
    selMap = clamp(i, 0, MAPS.length - 1);
    store.set(MAP_KEY, MAPS[selMap].id);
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
    if (v === "scores") void refreshBoard();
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
    clearShake();
    updateHud();
  }

  function startLevel(n: number): void {
    level = n;
    cfg = levelCfg(n);
    levelScore = 0;
    phase = "play";
    spawnTimer = 1.2;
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
    return Math.min((95 + (level - 1) * 6 + progress() * 25) * cfg.speed, 320);
  }

  function spawnInterval(): number {
    return cfg.interval * (1 - progress() * 0.15);
  }

  function makeEnemy(kind: number, x: number, y: number, vy?: number, vx = 0): Enemy {
    const def = ENEMIES[kind];
    // musuh makin tebal tiap 5 level (teri tetap sekali tembak)
    const hp = def.hp + (kind > 0 ? Math.floor((level - 1) / 5) : 0);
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
    const speed = Math.min(170 + (level - 1) * 10, 300);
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
    const n = 8 + Math.floor(level / 5) * 2;
    const turn = rng.next_f32() * Math.PI;
    for (let i = 0; i < n; i++) {
      spawnEBullet(e.x, e.y, (i / n) * Math.PI * 2 + turn, 115, 4.5);
    }
    burst(e.x, e.y, "#fb7185", 22);
    shake = Math.max(shake, 0.12);
  }

  function dropPowerUp(e: { kind: number; x: number; y: number }): void {
    const chance = ENEMIES[e.kind]?.drop ?? 0.12;
    if (rng.next_f32() < chance) {
      powerups.push({ x: e.x, y: e.y, r: 9, vy: 80, phase: rng.next_f32() * Math.PI * 2 });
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
    if (level + 1 > unlocked && level < LEVEL_COUNT) {
      unlocked = level + 1;
      store.set(UNLOCK_KEY, String(unlocked));
    }
    for (const eb of eBullets) burst(eb.x, eb.y, "#fda4af", 2);
    eBullets = [];
    invuln = Math.max(invuln, 2);
    showBanner(
      `LEVEL ${level} SELESAI`,
      bossName ? `${bossName} tumbang. Bonus +${bonus}` : `Bonus +${bonus}`,
      "#4ade80",
      3,
    );
    sfx.levelUp();
    updateHud();
  }

  // ---------- Boss ----------
  // 0 Anomali Ikan (level 5), 1 Anomali Marlin (10), 2 Anomali Kraken (15),
  // lalu berulang. Ikan dan marlin menyambar ke bawah setelah memberi tanda.
  function spawnBoss(): void {
    const kind = bossKind(level);
    const hp = bossHp(level);
    boss = {
      x: W / 2,
      y: -70,
      r: kind === 1 ? 36 : kind === 0 ? 42 : 44,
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
      mode: 0,
      modeT: 0,
      tx: W / 2,
      dashCd: kind === 1 ? 5 : 6,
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
      showBanner(ph === 2 ? "FASE 2" : "FASE 3", "Anomali makin ganas!", "#fb923c", 1.6);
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
    const name = BOSSES[b.kind]?.name ?? "Bos";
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
      player.tx += dx * 340 * k * dt;
      player.ty += dy * 300 * k * dt;
      clampTarget();
    }
    const follow = 1 - Math.exp(-dt * sh.agility);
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
        showBanner("PERINGATAN!", `${BOSSES[bossKind(level)].name} datang`, "#f43f5e", 2.6);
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

    // gerak peluru (rudal pelacak butuh daftar sasaran)
    const targets: { x: number; y: number }[] =
      sh.id === "siluman" ? [...enemies, ...(boss ? [boss] : [])] : [];
    for (let i = bullets.length - 1; i >= 0; i--) {
      const b = bullets[i];
      stepBullet(b, dt, targets);
      if (b.y < -30 || b.x < -20 || b.x > W + 20 || b.age > 5) bullets.splice(i, 1);
    }

    // gerak musuh
    for (let i = enemies.length - 1; i >= 0; i--) {
      const e = enemies[i];
      e.flash = Math.max(0, e.flash - dt);
      if (e.kind === 3 || e.kind === 5) {
        // turun sampai holdY, bertahan sambil menembak, lalu pergi
        if (e.y < e.holdY) {
          e.y += e.vy * dt;
        } else if (e.dwell > 0) {
          e.dwell -= dt;
          e.x = e.baseX + Math.sin(elapsed * 1.4 + e.phase) * 36;
          e.x = Math.max(e.r, Math.min(W - e.r, e.x));
          e.fireCd -= dt;
          if (e.fireCd <= 0) {
            fireEnemy(e);
            e.fireCd =
              e.kind === 5
                ? Math.max(1.2, 2.1 - (level - 1) * 0.06)
                : Math.max(0.8, 1.6 - (level - 1) * 0.05);
          }
        } else {
          e.y += 150 * dt;
        }
      } else if (e.kind === 4) {
        // barakuda: mendekat, membidik, lalu menyambar lurus
        if (e.mode === 0) {
          e.y += e.vy * 1.4 * dt;
          if (e.y >= e.holdY) {
            e.mode = 1;
            e.timer = Math.max(0.45, 0.7 - level * 0.015);
          }
        } else if (e.mode === 1) {
          e.timer -= dt;
          if (e.timer <= 0) {
            const a = aimAngle(e.x, e.y);
            const sp = 340 + level * 6;
            e.vx = Math.sin(a) * sp;
            e.vy = Math.cos(a) * sp;
            e.mode = 2;
          }
        } else {
          e.x += e.vx * dt;
          e.y += e.vy * dt;
        }
      } else {
        e.y += e.vy * dt;
        e.x += e.vx * dt;
      }
      if (e.kind === 1) {
        e.x = e.baseX + Math.sin(elapsed * 2.2 + e.phase) * 50;
        e.x = Math.max(e.r, Math.min(W - e.r, e.x));
      }
      if (e.y - e.r * 2 > H || e.x < -50 || e.x > W + 50) enemies.splice(i, 1);
    }

    if (boss) updateBoss(boss, dt);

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

    // boss nabrak kapal (pedang marlin menjulur ke bawah)
    if (boss && !boss.entering && invuln <= 0) {
      let touch = hit(player.x, player.y, player.r, boss.x, boss.y, boss.r * 0.8);
      if (!touch && boss.kind === 1) {
        const sy = boss.y + boss.r * 0.9;
        for (const f of [0.6, 1.2, 1.65]) {
          if (hit(player.x, player.y, player.r, boss.x, sy + boss.r * f, 7)) touch = true;
        }
      }
      if (touch) {
        hurtPlayer();
        if (lives <= 0) return;
      }
    }

    // peluru musuh
    for (let i = eBullets.length - 1; i >= 0; i--) {
      const b = eBullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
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
      p.y += p.vy * dt;
      if (hit(player.x, player.y, player.r + 8, p.x, p.y, p.r)) {
        if (weapon < MAX_WEAPON) {
          weapon++;
          upFlash = 0.8;
          sfx.levelUp();
        } else {
          score += 25;
          popup(p.x, p.y - 12, "+25", "#bef264");
          sfx.pickup();
        }
        burst(p.x, p.y, levelColor(weapon), 14);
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
    for (const p of powerups) drawPowerUp(ctx, p, elapsed);
    for (const e of enemies) drawEnemy(ctx, e, elapsed);
    if (boss) drawBoss(ctx, boss, elapsed);
    // percikan di bawah peluru, supaya peluru selalu paling jelas
    drawParticles(ctx, particles);
    for (const b of bullets) drawBullet(ctx, b);
    for (const b of eBullets) drawEnemyBullet(ctx, b, elapsed);

    const ghost = invuln > 0 && Math.floor(elapsed * 16) % 2 === 0;
    drawShip(ctx, ship().id, player.x, player.y, elapsed, weapon, ghost);
    if (upFlash > 0) drawLevelUp(ctx, player.x, player.y, 1 - upFlash / 0.8, weapon);
    drawFloatTexts(ctx, floats);

    if (state === "playing" || state === "paused") {
      const ratio = phase === "play" ? progress() : 1;
      drawLevelBar(ctx, W, ratio, phase === "boss" || phase === "warn" ? "#f43f5e" : "#67e8f9");
      drawWeaponPips(ctx, H, weapon);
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

  window.addEventListener("keyup", (e) => {
    const dir = KEY_MAP[e.key];
    if (dir) keys[dir] = false;
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });

  // Browser baru boleh memutar audio setelah ada sentuhan pertama.
  document.addEventListener("pointerdown", () => sfx.unlock(), { passive: true });

  // ---------- Input: menu ----------
  function onPrimary(): void {
    if (state === "playing") return;
    if (state === "paused") resume();
    else if (screen === "menu" && menuView === "ships") {
      if (shipView !== selShip) pickShip();
    } else if (screen === "menu" && menuView === "maps") {
      start();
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
    const ok = await submitScore(name, score);
    if (ok) {
      $overText.textContent = "Skor terkirim.";
      setShown($form, false, "flex");
    } else {
      $overText.textContent = "Gagal kirim, coba lagi.";
      submitted = false;
    }
    await refreshBoard();
  });

  // ---------- Mulai ----------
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
