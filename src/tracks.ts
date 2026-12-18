// Lagu latar tiap map. Murni data + satu fungsi yang mengubah "langkah ke-n"
// menjadi daftar nada/drum; audio.ts yang memainkannya lewat Web Audio.
// 32 langkah = 4 birama x 8 not seperdelapan. Versi bos: lebih cepat + drum penuh.

export type Wave = OscillatorType;

export interface Track {
  bpm: number;
  bossBpm: number;
  root: number; // nada bas (Hz)
  scale: number[]; // semiton dari root
  chord: number[]; // derajat tangga nada yang ditumpuk di atas derajat bas
  bars: number[]; // derajat bas tiap birama (4)
  bass: number[]; // langkah (0..7) tempat bas berbunyi
  bassWave: Wave;
  bassVol: number;
  drone?: boolean; // bas ditahan satu birama penuh
  arp: number[]; // 8 langkah: indeks nada akor, -1 = diam
  arpOct: number;
  arpWave: Wave;
  arpVol: number;
  lead: number[][]; // 4 birama x 8 langkah: derajat dari root, -1 = diam
  leadOct: number;
  leadWave: Wave;
  leadVol: number;
  leadLen: number; // panjang nada lead (dalam langkah)
  organ?: boolean; // lead dilapis satu oktaf di atas (bunyi organ)
  drums: "none" | "light"; // saat bermain biasa; bos selalu drum penuh
}

export type Ev =
  | { k: "tone"; f: number; len: number; wave: Wave; vol: number }
  | { k: "kick" | "snare" | "hat" };

export const TRACKS: Record<string, Track> = {
  // 96 BPM, pentatonik mayor, tenang
  dalam: {
    bpm: 96,
    bossBpm: 124,
    root: 55,
    scale: [0, 2, 4, 7, 9],
    chord: [0, 2, 4, 5],
    bars: [0, 2, 3, 1],
    bass: [0, 4],
    bassWave: "triangle",
    bassVol: 0.04,
    arp: [0, 1, 2, 1, 3, 2, 1, 2],
    arpOct: 2,
    arpWave: "sine",
    arpVol: 0.015,
    lead: [
      [-1, 4, -1, -1, 2, -1, -1, -1],
      [0, -1, 2, -1, -1, 4, -1, -1],
      [-1, 5, -1, 4, -1, -1, 2, -1],
      [4, -1, -1, 2, -1, 0, -1, -1],
    ],
    leadOct: 3,
    leadWave: "sine",
    leadVol: 0.02,
    leadLen: 2,
    drums: "none",
  },
  // 112 BPM, lydian, ceria
  terumbu: {
    bpm: 112,
    bossBpm: 138,
    root: 65.41,
    scale: [0, 2, 4, 6, 7, 9, 11],
    chord: [0, 2, 4, 7],
    bars: [0, 1, 4, 1],
    bass: [0, 3, 4, 7],
    bassWave: "triangle",
    bassVol: 0.04,
    arp: [0, 1, 2, 3, 2, 1, 2, 1],
    arpOct: 2,
    arpWave: "triangle",
    arpVol: 0.02,
    lead: [
      [4, -1, 6, 7, 6, -1, 4, -1],
      [5, -1, 7, 8, 7, -1, 5, -1],
      [4, 6, 7, 9, 7, 6, 4, -1],
      [5, 4, 2, -1, 4, -1, -1, -1],
    ],
    leadOct: 3,
    leadWave: "square",
    leadVol: 0.011,
    leadLen: 1,
    drums: "light",
  },
  // 88 BPM, minor, lonceng dingin
  es: {
    bpm: 88,
    bossBpm: 114,
    root: 49,
    scale: [0, 2, 3, 5, 7, 8, 10],
    chord: [0, 2, 4, 7],
    bars: [0, 5, 3, 4],
    bass: [0],
    bassWave: "sine",
    bassVol: 0.055,
    arp: [0, -1, 2, -1, 1, -1, 2, -1],
    arpOct: 2,
    arpWave: "sine",
    arpVol: 0.016,
    lead: [
      [4, -1, -1, -1, 2, -1, -1, -1],
      [3, -1, -1, -1, -1, -1, 2, -1],
      [0, -1, -1, -1, 2, -1, -1, -1],
      [1, -1, -1, -1, -1, -1, -1, -1],
    ],
    leadOct: 4,
    leadWave: "sine",
    leadVol: 0.03,
    leadLen: 4,
    drums: "none",
  },
  // 100 BPM, harmonic minor, organ
  bangkai: {
    bpm: 100,
    bossBpm: 128,
    root: 55,
    scale: [0, 2, 3, 5, 7, 8, 11],
    chord: [0, 2, 4, 7],
    bars: [0, 3, 4, 0],
    bass: [0, 4],
    bassWave: "triangle",
    bassVol: 0.045,
    arp: [0, 2, 1, 2, 0, 2, 1, 2],
    arpOct: 2,
    arpWave: "sine",
    arpVol: 0.016,
    lead: [
      [4, -1, -1, 3, 2, -1, -1, -1],
      [3, -1, -1, 2, 1, -1, -1, -1],
      [2, -1, 3, -1, 4, -1, 6, -1],
      [7, -1, 6, -1, 4, -1, -1, -1],
    ],
    leadOct: 3,
    leadWave: "triangle",
    leadVol: 0.02,
    leadLen: 2,
    organ: true,
    drums: "none",
  },
  // 132 BPM, phrygian, bas berat
  magma: {
    bpm: 132,
    bossBpm: 154,
    root: 73.42,
    scale: [0, 1, 3, 5, 7, 8, 10],
    chord: [0, 2, 4, 7],
    bars: [0, 1, 0, 6],
    bass: [0, 2, 3, 4, 6, 7],
    bassWave: "sawtooth",
    bassVol: 0.045,
    arp: [0, -1, 1, -1, 2, -1, 1, -1],
    arpOct: 2,
    arpWave: "square",
    arpVol: 0.011,
    lead: [
      [0, -1, 1, 0, -1, -1, -1, -1],
      [1, -1, 2, 1, -1, -1, -1, -1],
      [0, -1, 1, 0, 4, -1, 2, 1],
      [0, -1, -1, -1, 6, -1, -1, -1],
    ],
    leadOct: 3,
    leadWave: "sawtooth",
    leadVol: 0.012,
    leadLen: 1,
    drums: "light",
  },
  // 78 BPM, drone sepi, disonan
  palung: {
    bpm: 78,
    bossBpm: 108,
    root: 82.41,
    scale: [0, 1, 3, 5, 6, 8, 10],
    chord: [0, 1, 4, 6],
    bars: [0, 0, 1, 0],
    bass: [0],
    bassWave: "sine",
    bassVol: 0.05,
    drone: true,
    arp: [0, -1, -1, -1, -1, 2, -1, -1],
    arpOct: 2,
    arpWave: "sine",
    arpVol: 0.012,
    lead: [
      [-1, -1, -1, 1, -1, -1, -1, -1],
      [-1, -1, 4, -1, -1, -1, -1, -1],
      [0, -1, -1, -1, -1, -1, 1, -1],
      [-1, -1, -1, -1, 5, -1, -1, -1],
    ],
    leadOct: 3,
    leadWave: "sine",
    leadVol: 0.014,
    leadLen: 3,
    drums: "none",
  },
};

export const DEFAULT_TRACK = "dalam";

// Frekuensi derajat tangga nada (boleh melewati satu oktaf), oct = oktaf di atas root.
export function degreeFreq(tr: Track, deg: number, oct: number): number {
  const n = tr.scale.length;
  const o = Math.floor(deg / n);
  const i = ((deg % n) + n) % n;
  return tr.root * 2 ** (oct + (tr.scale[i] + 12 * o) / 12);
}

export function stepEvents(tr: Track, step: number, boss: boolean): Ev[] {
  const bar = Math.floor(step / 8) % 4;
  const s = step % 8;
  const d = tr.bars[bar];
  const out: Ev[] = [];
  const boost = boss ? 1.12 : 1;

  // bas: derajat bas pada langkah pertama, sisanya bergantian akar / kuint
  if (tr.drone) {
    if (s === 0) out.push({ k: "tone", f: degreeFreq(tr, d, 0), len: 8, wave: tr.bassWave, vol: tr.bassVol * boost });
  } else {
    const idx = tr.bass.indexOf(s);
    if (idx >= 0) {
      const deg = idx % 2 === 1 && s !== 0 ? d + 4 : d;
      out.push({ k: "tone", f: degreeFreq(tr, deg, 0), len: 1.8, wave: tr.bassWave, vol: tr.bassVol * boost });
    }
  }

  // arpeggio akor
  const a = tr.arp[s];
  if (a >= 0) {
    const deg = d + tr.chord[a % tr.chord.length];
    out.push({ k: "tone", f: degreeFreq(tr, deg, tr.arpOct), len: 0.9, wave: tr.arpWave, vol: tr.arpVol * boost });
  }

  // melodi
  const l = tr.lead[bar][s];
  if (l >= 0) {
    const f = degreeFreq(tr, l, tr.leadOct);
    out.push({ k: "tone", f, len: tr.leadLen, wave: tr.leadWave, vol: tr.leadVol });
    if (tr.organ) out.push({ k: "tone", f: f * 2, len: tr.leadLen, wave: "sine", vol: tr.leadVol * 0.5 });
  }

  // drum: bos selalu penuh; saat biasa hanya "light" yang punya kick
  if (boss) {
    if (s === 0 || s === 4) out.push({ k: "kick" });
    if (s === 2 || s === 6) out.push({ k: "snare" });
    if (s % 2 === 1) out.push({ k: "hat" });
  } else if (tr.drums === "light" && (s === 0 || s === 4)) {
    out.push({ k: "kick" });
  }
  return out;
}
