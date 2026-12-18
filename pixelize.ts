// Pixelizer: melukis gambar vektor ke kanvas kecil (1 sel = CELL piksel game), membuang tepi
// yang setengah transparan, membatasi jumlah tingkat warna, lalu memberi garis tepi gelap.
// Hasilnya dipakai lewat sprite() jadi dilukis sekali dan di-cache, tidak berat per frame.

type Ctx = CanvasRenderingContext2D;

export const CELL = 2;
const LEVELS = 5; // tingkat warna per kanal (makin kecil makin "kasar")
const OUTLINE: [number, number, number] = [4, 16, 28];

// Efek halus (shadowBlur) tidak cocok untuk pixel art: abaikan saat melukis ke kanvas kecil.
function flat(c: Ctx): Ctx {
  return new Proxy(c, {
    set(t, p, v) {
      if (p === "shadowBlur" || p === "shadowColor") return true;
      (t as unknown as Record<string | symbol, unknown>)[p] = v;
      return true;
    },
    get(t, p) {
      const v = (t as unknown as Record<string | symbol, unknown>)[p];
      return typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    },
  });
}

// Bungkus fungsi lukis vektor menjadi fungsi lukis pixel untuk sprite(key, w, h, ...).
export function pixelPaint(w: number, h: number, paint: (c: Ctx) => void, outline = true): (c: Ctx) => void {
  return (c) => {
    const lw = Math.ceil(w / CELL);
    const lh = Math.ceil(h / CELL);
    const lo = document.createElement("canvas");
    lo.width = lw;
    lo.height = lh;
    const lc = lo.getContext("2d");
    if (!lc) return;
    lc.scale(1 / CELL, 1 / CELL);
    lc.translate(w / 2, h / 2);
    paint(flat(lc));
    lc.setTransform(1, 0, 0, 1, 0, 0);

    const img = lc.getImageData(0, 0, lw, lh);
    const d = img.data;
    const solid = new Uint8Array(lw * lh);
    const step = 255 / (LEVELS - 1);
    for (let i = 0; i < lw * lh; i++) {
      const o = i * 4;
      if (d[o + 3] < 96) {
        d[o + 3] = 0;
        continue;
      }
      solid[i] = 1;
      d[o + 3] = 255;
      for (let k = 0; k < 3; k++) d[o + k] = Math.round(d[o + k] / step) * step;
    }
    if (outline) {
      for (let y = 0; y < lh; y++) {
        for (let x = 0; x < lw; x++) {
          const i = y * lw + x;
          if (solid[i]) continue;
          const near =
            (x > 0 && solid[i - 1]) || (x < lw - 1 && solid[i + 1]) || (y > 0 && solid[i - lw]) || (y < lh - 1 && solid[i + lw]);
          if (near) {
            const o = i * 4;
            d[o] = OUTLINE[0];
            d[o + 1] = OUTLINE[1];
            d[o + 2] = OUTLINE[2];
            d[o + 3] = 255;
          }
        }
      }
    }
    lc.putImageData(img, 0, 0);
    c.imageSmoothingEnabled = false;
    c.drawImage(lo, -w / 2, -h / 2, lw * CELL, lh * CELL);
  };
}

// Posisi pixel: dibulatkan ke kelipatan CELL.
export const snap = (v: number): number => Math.round(v / CELL) * CELL;
