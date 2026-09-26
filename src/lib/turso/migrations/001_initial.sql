CREATE TABLE threat_models (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, input_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','analyzing','completed','failed')),
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE analysis_runs (
  id TEXT PRIMARY KEY, threat_model_id TEXT NOT NULL REFERENCES threat_models(id),
  score INTEGER NOT NULL, posture TEXT NOT NULL, summary TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE findings (
  id TEXT PRIMARY KEY, threat_model_id TEXT NOT NULL REFERENCES threat_models(id),
  category TEXT NOT NULL, severity TEXT NOT NULL, payload_json TEXT NOT NULL
);
