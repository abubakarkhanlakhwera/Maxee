-- Migration: Remove duplicated cost columns from traces, add cost_log_id FK
-- The traces table now references cost_logs via cost_log_id instead of duplicating
-- total_tokens and total_cost_usd. Analytics queries JOIN cost_logs for cost data.

-- SQLite doesn't support DROP COLUMN in older versions, so the old columns
-- remain as dead weight in existing DBs. The cost_log_id column is added
-- via ALTER TABLE in DatabaseService._run_migrations().

-- Supabase migration (applied via mcp_supabase_apply_migration):
-- ALTER TABLE traces DROP COLUMN IF EXISTS total_tokens;
-- ALTER TABLE traces DROP COLUMN IF EXISTS total_cost_usd;
-- ALTER TABLE traces ADD COLUMN IF NOT EXISTS cost_log_id UUID REFERENCES cost_logs(id) ON DELETE SET NULL;
-- CREATE INDEX IF NOT EXISTS idx_traces_cost_log_id ON traces(cost_log_id);
