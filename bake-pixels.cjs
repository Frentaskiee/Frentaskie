// Membuat ulang src/pixeldata.ts dari gambar vektor kapal dan musuh (drawShipVector, drawEnemyVector).
// Dipakai kalau desain vektor berubah. Butuh: node, tsc (typescript), dan playwright terpasang.
//   node tools/bake-pixels.cjs
const { spawnSync } = require("child_process");
const http = require("http");
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const outDir = path.join(root, ".bake");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, "tools"), { recursive: true });
const tsc = spawnSync(process.env.TSC || "tsc", ["-p", "tsconfig.json", "--outDir", path.join(outDir, "js"), "--noEmit", "false"], { cwd: root, stdio: "inherit" });
if (tsc.status !== 0) process.exit(tsc.status ?? 1);
fs.copyFileSync(path.join(__dirname, "bake.html"), path.join(outDir, "tools", "bake.html"));

const types = { ".html": "text/html", ".js": "text/javascript" };
const server = http.createServer((req, res) => {
  const f = path.join(outDir, decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
    res.end(data);
  });
});

server.listen(0, async () => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    page.on("pageerror", (e) => console.error("Galat halaman:", e.message));
    await page.goto(`http://localhost:${server.address().port}/tools/bake.html`);
    await page.waitForFunction("window.__done === true", null, { timeout: 60000 });
    const d = await page.evaluate(() => window.__baked);
    const q = (o) => JSON.stringify(o);
    let out = `// DIHASILKAN oleh tools/bake-pixels.cjs dari gambar vektor kapal dan musuh. Jangan diubah tangan:
// jalankan ulang alat itu kalau desain vektornya berubah. 1 sel = 2 piksel game.
// frames = 2 bingkai animasi; dx, dy = pusat sprite relatif ke titik tengah entitas (dalam sel).

export interface BakedSprite {
  w: number;
  h: number;
  dx: number;
  dy: number;
  pal: Record<string, string>;
  frames: string[][];
}

export const SHIP_PIXELS: Record<string, BakedSprite[]> = {
`;
    for (const [k, v] of Object.entries(d.ships)) out += `  ${k}: [\n${v.map((s) => `    ${q(s)},\n`).join("")}  ],\n`;
    out += "};\n\nexport const ENEMY_PIXELS: Record<number, BakedSprite> = {\n";
    for (const [k, v] of Object.entries(d.enemies)) out += `  ${k}: ${q(v)},\n`;
    out += "};\n";
    fs.writeFileSync(path.join(root, "src", "pixeldata.ts"), out);
    console.log("src/pixeldata.ts diperbarui:", out.length, "byte");
  } finally {
    await browser.close();
    server.close();
    fs.rmSync(outDir, { recursive: true, force: true });
  }
});
