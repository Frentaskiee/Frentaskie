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
}

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

const MAX_SCORE = 1_000_000;

function json(data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extra } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/scores" && request.method === "GET") {
      const { results } = await env.DB
        .prepare("SELECT name, score FROM scores ORDER BY score DESC, id ASC LIMIT 10")
        .all();
      // cache singkat di edge supaya D1 nggak dibaca tiap request
      return json(results, 200, { "cache-control": "public, max-age=10" });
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

      let body: ScoreBody;
      try {
        body = await request.json<ScoreBody>();
      } catch {
        return json({ error: "JSON tidak valid" }, 400);
      }

      const name = typeof body.name === "string" ? body.name.trim().slice(0, 12) : "";
      const score = typeof body.score === "number" ? Math.floor(body.score) : -1;

      if (name.length === 0 || score < 0 || score > MAX_SCORE) {
        return json({ error: "Data tidak valid" }, 400);
      }

      await env.DB
        .prepare("INSERT INTO scores (name, score) VALUES (?1, ?2)")
        .bind(name, score)
        .run();
      return json({ ok: true }, 201);
    }

    if (url.pathname === "/api/scores") {
      return json({ error: "Method tidak didukung" }, 405, { allow: "GET, POST" });
    }

    return json({ error: "Tidak ditemukan" }, 404);
  },
};