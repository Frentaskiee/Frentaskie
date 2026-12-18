interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

interface Env {
  DB: D1Database;
  SCORE_LIMITER?: RateLimiter; // opsional, jadi dev lokal tetap jalan tanpa binding
}

interface ScoreBody {
  name?: unknown;
  score?: unknown;
  map?: unknown;
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

// Batas atas yang masih masuk akal (kira-kira level 80+). Skor dikirim dari
// klien, jadi ini cuma pagar, bukan jaminan anti-curang.
const MAX_SCORE = 100_000;

// Harus sama dengan id di src/maps.ts. Tambahkan di sini saat menambah map baru.
const MAP_IDS = ["dalam", "terumbu", "es", "bangkai", "magma", "palung"];
const DEFAULT_MAP = "dalam";

// Id kosong / tak dikenal jatuh ke map default (klien lama tetap jalan).
function normalizeMap(value: unknown): string {
  return typeof value === "string" && MAP_IDS.includes(value) ? value : DEFAULT_MAP;
}

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/scores" && request.method === "GET") {
      const mapId = normalizeMap(url.searchParams.get("map"));
      try {
        const { results } = await env.DB
          .prepare("SELECT name, score FROM scores WHERE map_id = ?1 ORDER BY score DESC, id ASC LIMIT 10")
          .bind(mapId)
          .all();
        // cache singkat supaya D1 nggak dibaca tiap request (per map, karena map ada di query string)
        return json(results, 200, { "cache-control": "public, max-age=10" });
      } catch {
        return json({ error: "Database bermasalah" }, 500);
      }
    }

    if (url.pathname === "/api/scores" && request.method === "POST") {
      // batasi kiriman skor per IP (diatur di wrangler.toml)
      if (env.SCORE_LIMITER) {
        const ip = request.headers.get("cf-connecting-ip") ?? "anon";
        const { success } = await env.SCORE_LIMITER.limit({ key: ip });
        if (!success) {
          return json({ error: "Terlalu sering, coba lagi sebentar" }, 429, { "retry-after": "60" });
        }
      }

      let body: ScoreBody | null;
      try {
        body = await request.json<ScoreBody | null>();
      } catch {
        return json({ error: "JSON tidak valid" }, 400);
      }
      if (typeof body !== "object" || body === null || Array.isArray(body)) {
        return json({ error: "Data tidak valid" }, 400);
      }

      const name = typeof body.name === "string" ? body.name.trim().slice(0, 12) : "";
      const score = typeof body.score === "number" ? Math.floor(body.score) : -1;

      const mapId = normalizeMap(body.map);

      if (name.length === 0 || score < 0 || score > MAX_SCORE) {
        return json({ error: "Data tidak valid" }, 400);
      }

      try {
        await env.DB
          .prepare("INSERT INTO scores (name, score, map_id) VALUES (?1, ?2, ?3)")
          .bind(name, score, mapId)
          .run();
      } catch {
        return json({ error: "Database bermasalah" }, 500);
      }
      return json({ ok: true }, 201);
    }

    if (url.pathname === "/api/scores") {
      return json({ error: "Method tidak didukung" }, 405, { allow: "GET, POST" });
    }

    return json({ error: "Tidak ditemukan" }, 404);
  },
};