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
