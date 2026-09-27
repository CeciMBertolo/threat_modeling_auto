ALTER TABLE threat_models ADD COLUMN archived_at TEXT;
ALTER TABLE analysis_runs ADD COLUMN input_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE analysis_runs ADD COLUMN output_tokens INTEGER NOT NULL DEFAULT 0;
ALTER TABLE analysis_runs ADD COLUMN ai_cost_usd REAL NOT NULL DEFAULT 0;
ALTER TABLE analysis_runs ADD COLUMN estimated_impact_usd REAL NOT NULL DEFAULT 0;
