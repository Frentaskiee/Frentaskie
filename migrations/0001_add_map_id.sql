-- Untuk database yang SUDAH ada. Jalankan sekali saja (skor lama masuk map 'dalam').
ALTER TABLE scores ADD COLUMN map_id TEXT NOT NULL DEFAULT 'dalam';
DROP INDEX IF EXISTS idx_scores_score;
CREATE INDEX IF NOT EXISTS idx_scores_map_score ON scores (map_id, score DESC, id ASC);
