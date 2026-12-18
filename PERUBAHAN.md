# Perubahan (semua kapal, kroco, dan bos jadi pixel art)

File baru: src/pixels.ts, src/pixeldata.ts (dihasilkan), tools/bake-pixels.cjs, tools/bake.html.
File berubah: src/ships.ts, src/draw.ts, src/main.ts, src/menu.ts, .gitignore, README.md.
Tidak ada perubahan database.

- 8 kapal x 4 level senjata x 2 bingkai animasi sekarang sprite pixel (1 sel = 2 piksel game).
  Jejak gelembung dan percikan level 4 juga digambar berpetak piksel.
- 7 jenis kroco (teri, ubur, nautilus, pemancing, barakuda, cumi, ranjau) jadi sprite pixel 2 bingkai.
  Tanda bahaya tetap ada: berkedip jelang menembak (pemancing, cumi), berkedip merah saat barakuda mengunci,
  lampu ranjau berkedip, kilat putih saat kena tembak.
- Bos sudah sprite pixel sejak awal; sekarang digambar di posisi bulat dan kanvas dimatikan penghalusannya, jadi tidak blur lagi.
- Pratinjau kapal di menu digambar 2x lebih besar (tetap tajam), kartu kapal di beranda memakai render pixelated.
- Gambar vektor lama tidak dibuang: jadi bahan alat pembuat sprite. Kalau desain vektor diubah:
  node tools/bake-pixels.cjs  (butuh playwright dan tsc) lalu build ulang.

Pasang: npm run build, npm run dev untuk tes, lalu npm run deploy.

## Pixel tahap 2 — peluru, power-up, efek
- `src/pixelize.ts` (baru): pengubah gambar vektor jadi pixel saat runtime (sel 2px, tepi tegas, 5 tingkat warna, garis tepi gelap), hasilnya di-cache lewat `sprite()`.
- Peluru pemain: arah dibulatkan 15°, plasma 8 bingkai putar. Peluru musuh: 2 bingkai. Power-up: berdenyut 2 ukuran.
- Partikel/bintang/efek level-up/bola isi daya bos/rantai jangkar: kotak rata grid. Gelap Palung berundak. Puing berputar kelipatan 90°.
- `blit()` membulatkan posisi supaya tajam.
- Perbaikan: animasi pixel kapal/musuh/peluru musuh error saat waktu negatif (indeks bingkai -1). Sekarang modulo selalu positif.

## Power-up baru
- Jenis (`PowerKind`): senjata (hijau, seperti dulu), **perisai** (biru), **slow** (ungu), **magnet** (oranye). Peluang jatuh: 55% / 20% / 13% / 12%. Peluang musuh menjatuhkan power-up tidak diubah.
- Perisai: menahan 1 serangan (maks 2 muatan), lalu kapal kebal 1 detik. Tidak hilang saat pindah level. Kalau sudah penuh, drop perisai diganti senjata.
- Slow: 5 detik, musuh, bos, peluru musuh, dan rintangan map bergerak setengah kecepatan.
- Magnet: 8 detik, power-up dalam jarak 170 tertarik ke kapal.
- Ikon pixel + bar sisa waktu di kiri bawah layar; cincin perisai dan titik magnet di sekitar kapal.

## Penyesuaian HP bos
- HP bos dikali 0.55 / 0.8 / 1.15 / 1.6 menurut level senjata pemain saat bos muncul (senjata 1 / 2 / 3 / 4).
- Dasar: uji bot yang mengarahkan tembakan ke bos. Senjata penuh: bos tumbang 16-43 detik (terlalu cepat). Senjata lemah: 2-5 menit (terlalu lama).
- Angka ini perkiraan dari bot, bukan dari pemain asli. Setel ulang setelah dicoba main.
