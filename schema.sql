CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    score INTEGER NOT NULL CHECK (score >= 0),
    map_id TEXT NOT NULL DEFAULT 'dalam',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

DROP INDEX IF EXISTS idx_scores_score;
CREATE INDEX IF NOT EXISTS idx_scores_map_score ON scores (map_id, score DESC, id ASC);
