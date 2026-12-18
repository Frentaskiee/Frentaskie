import type { ScoreRow } from "./types.js";

export async function fetchScores(mapId: string): Promise<ScoreRow[]> {
  try {
    // no-cache: selalu cek ulang ke server, supaya skor yang baru dikirim langsung muncul
    const res = await fetch(`/api/scores?map=${encodeURIComponent(mapId)}`, { cache: "no-cache" });
    if (!res.ok) return [];
    return (await res.json()) as ScoreRow[];
  } catch {
    return [];
  }
}

export async function submitScore(name: string, score: number, mapId: string): Promise<boolean> {
  try {
    const res = await fetch("/api/scores", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name, score, map: mapId }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
