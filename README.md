# Selam Samudra

Game arcade web bertema retro laut. Logika di TypeScript, fisika di Rust
(WebAssembly), tampilan di Tailwind CSS v4, leaderboard di Cloudflare Worker + D1.

## Jalanin

```
npm install
npm run db:local
npm run build      # Rust -> wasm, Tailwind -> public/app.css, TypeScript -> public/js
npm run dev
```

Saat mengubah tampilan, jalankan `npm run watch:css` di terminal lain supaya
`public/app.css` ikut diperbarui. Tailwind memindai `public/index.html` dan semua
`src/*.ts`, jadi class yang ditulis di string TypeScript juga ikut terbaca
(tulis nama class utuh, jangan disambung-sambung).

## Deploy

```
npm run db:remote
npm run deploy
```

## Struktur

| File | Isi |
| --- | --- |
| `src/input.css` | Tailwind v4: warna/font/animasi tema (`@theme`) dan komponen pixel (`pixel-box`, `pixel-btn`, ...) |
| `public/index.html` | Layar game (HUD, kanvas, panel kontrol arcade) dan layar menu |
| `src/menu.ts` | Daftar menu beranda (`MENU_ITEMS`) + pemandangan retro laut |
| `src/bosses.ts` | Skrip bos berfase (`BOSS_SCRIPTS`, per id seni pixel) + serangan bertanda peringatan (tentakel, kolom cahaya) |
| `src/hazards.ts` | Rintangan ciri khas map (dinding karang, puing, lava, gelap) |
| `src/tracks.ts` | Lagu latar tiap map (data: BPM, tangga nada, pola) |
| `src/pixels.ts`, `src/pixeldata.ts` | Gambar kapal dan kroco dari sprite pixel (data dihasilkan alat di `tools/bake-pixels.cjs` dari gambar vektor di `ships.ts` / `draw.ts`) |
| `src/maps.ts` | Daftar map (`MAPS`) + pelukis latar |
| `src/joystick.ts` | Joystick analog di panel kontrol |
| `src/fx.ts` | Tingkat kualitas render + sprite cache |
| `src/main.ts` | Alur game, menu, input |
| `src/draw.ts`, `src/ships.ts` | Gambar musuh, bos, peluru, kapal |

## Menambah menu

Tambah satu objek di `MENU_ITEMS` (`src/menu.ts`). Isi `go` untuk membuka layar
menu lain, `act` untuk aksi langsung, atau `soon: true` untuk tombol terkunci.
Daftar menu otomatis scroll kalau isinya banyak.

## Menambah map

Tambah satu objek di `MAPS` (`src/maps.ts`): warna laut, warna partikel, jenis
dekorasi (`coral | kelp | ice | rock | plank | glow`), dan kecepatan gulir.
Kartu di menu Map dan thumbnail-nya dibuat otomatis. Tiap map juga punya `diff` (pengali HP, kecepatan, dan tembakan musuh) dan
`trait` (ciri khas: `reef`, `ice`, `debris`, `lava`, `dark`). Rintangan ada di `src/hazards.ts`;
licin (`ice`) dan gelap (`dark`) ditangani di `src/main.ts`.

## Kontrol

- Layar sentuh: joystick di panel bawah (posisi kiri/kanan di Setelan), tombol
  merah = jeda, tombol kuning = suara. Tembakan otomatis.
- Desktop: panah/WASD atau mouse, `P`/`Esc` jeda, `M` suara. Panel kontrol
  disembunyikan otomatis; bisa dipaksa tampil di Setelan > Panel kontrol.

## Performa (HP lemah)

- Peluru dan peluru musuh digambar dari sprite yang dilukis sekali, bukan
  gradient + `shadowBlur` per peluru per frame.
- Latar dirender sekali ke kanvas luar-layar; tiap frame hanya `drawImage`.
- Kanvas game tidak digambar sama sekali saat menu terbuka atau game dijeda.
- Getar layar lewat CSS transform; tombol HUD pindah ke DOM; HUD hanya disentuh
  saat nilainya berubah.
- Tanpa `backdrop-filter` dan animasi `box-shadow`; animasi CSS hanya transform/opacity.
- Kualitas: Hemat / Otomatis / Tinggi (Setelan). Otomatis menurunkan sendiri kalau
  rata-rata frame di bawah ~40 fps dan mengingat pilihannya.
- Cek tabrakan memakai tolak-cepat berbasis kotak sebelum memanggil wasm.

Font pixel (Press Start 2P) dimuat dari Google Fonts tanpa memblokir tampilan;
kalau gagal dimuat, game memakai font monospace bawaan.

## Menambah bos berskrip

Tambah satu objek di `BOSS_SCRIPTS` (`src/bosses.ts`) dengan kunci id seni pixel bos
(mis. `guardian_reef`). Skrip menerima `b.phase` (1..3) dan memakai `BossHost` untuk menembak,
memanggil musuh, dan membuat serangan bertanda peringatan. Bos tanpa skrip memakai perilaku lama (sekarang semua bos map sudah berskrip).

## Menambah lagu

Tambah satu objek di `TRACKS` (`src/tracks.ts`) dengan kunci id map. Isinya BPM biasa dan BPM bos, nada dasar,
tangga nada (semiton), derajat bas tiap birama, pola arpeggio, dan melodi 4 birama.

## Menambah kapal

Tambah objek di `SHIPS` (`src/ships.ts`), case di `pattern()` dan `drawShip()`, serta sprite beranda di
`SURFACE_SUBS` (`src/sprites.ts`). Isi `unlock` dengan id map agar kapal terbuka setelah bos akhir map itu kalah.
`perk` (`lava` / `light`) memberi kemampuan pasif.
