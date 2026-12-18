# Perubahan (Part 7: soundtrack per map)

File baru: src/tracks.ts. File berubah: src/audio.ts, src/main.ts, README.md. Tidak ada file audio, semua tetap Web Audio.

Lagu tiap map (BPM biasa -> BPM bos):
- Laut Dalam: 96 -> 124, pentatonik mayor, tenang.
- Terumbu: 112 -> 138, lydian, ceria (kick ringan).
- Samudra Es: 88 -> 114, minor, lonceng dingin.
- Kapal Karam: 100 -> 128, harmonic minor, organ.
- Palung Magma: 132 -> 154, phrygian, bas sawtooth berat (kick ringan).
- Palung Gelap: 78 -> 108, drone sepi, disonan.

Saat bos muncul: lagu map yang sama jadi lebih cepat dan ditambah drum penuh (kick, snare, hi-hat).
Lagu dipilih otomatis menurut map yang dimainkan. Menambah lagu = tambah satu objek di TRACKS (src/tracks.ts).
Pasang: npm run build, npm run dev untuk tes, lalu npm run deploy.
