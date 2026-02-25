-- Migration: 003_add_traces_spans_feedback
-- Feature: 001-offline-db-sync
-- Description: Add missing tables (traces, spans, feedback) and
--              add updated_at column to api_key_pool.
--              Enable RLS with user-scoped policies on new tables.
-- Target: Supabase PostgreSQL (already applied via MCP)

-- ============================================================
-- 1. api_key_pool: add updated_at column
-- ============================================================
ALTER TABLE api_key_pool
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

UPDATE api_key_pool SET updated_at = created_at;

-- ============================================================
-- 2. traces table
-- ============================================================
CREATE TABLE IF NOT EXISTS traces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    conversation_id UUID REFERENCES conversations(id),
    session_id UUID,
    name TEXT NOT NULL DEFAULT 'chat_completion',
    run_type TEXT NOT NULL DEFAULT 'chain',
    status TEXT NOT NULL DEFAULT 'pending',
    input JSONB DEFAULT '{}'::jsonb,
    output JSONB DEFAULT '{}'::jsonb,
    error TEXT,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    total_cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    provider_key TEXT,
    model TEXT,
    tags JSONB DEFAULT '[]'::jsonb,
    metadata JSONB DEFAULT '{}'::jsonb,
    feedback_score DOUBLE PRECISION,
    feedback_comment TEXT,
    parent_trace_id UUID,
    sync_status TEXT NOT NULL DEFAULT 'synced',
    start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_time TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_traces_user_id ON traces(user_id);
CREATE INDEX IF NOT EXISTS idx_traces_conversation_id ON traces(conversation_id);
CREATE INDEX IF NOT EXISTS idx_traces_created_at ON traces(created_at);

-- ============================================================
-- 3. spans table
-- ============================================================
CREATE TABLE IF NOT EXISTS spans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    trace_id UUID NOT NULL REFERENCES traces(id),
    parent_span_id UUID,
    user_id UUID REFERENCES auth.users(id),
    name TEXT NOT NULL,
    span_type TEXT NOT NULL DEFAULT 'llm',
    status TEXT NOT NULL DEFAULT 'pending',
    input JSONB DEFAULT '{}'::jsonb,
    output JSONB DEFAULT '{}'::jsonb,
    error TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost_usd DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    provider_key TEXT,
    model TEXT,
    metadata JSONB DEFAULT '{}'::jsonb,
    events JSONB DEFAULT '[]'::jsonb,
    sync_status TEXT NOT NULL DEFAULT 'synced',
    start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
    end_time TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_spans_trace_id ON spans(trace_id);
CREATE INDEX IF NOT EXISTS idx_spans_user_id ON spans(user_id);
CREATE INDEX IF NOT EXISTS idx_spans_created_at ON spans(created_at);

-- ============================================================
-- 4. feedback table
-- ============================================================
CREATE TABLE IF NOT EXISTS feedback (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id),
    trace_id UUID REFERENCES traces(id),
    span_id UUID REFERENCES spans(id),
    message_id UUID,
    conversation_id UUID,
    score DOUBLE PRECISION,
    value TEXT,
    comment TEXT,
    correction TEXT,
    feedback_source TEXT NOT NULL DEFAULT 'user',
    sync_status TEXT NOT NULL DEFAULT 'synced',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_feedback_user_id ON feedback(user_id);
CREATE INDEX IF NOT EXISTS idx_feedback_trace_id ON feedback(trace_id);
CREATE INDEX IF NOT EXISTS idx_feedback_created_at ON feedback(created_at);

-- ============================================================
-- 5. RLS on new tables
-- ============================================================

-- traces
ALTER TABLE traces ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own traces"
  ON traces FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own traces"
  ON traces FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own traces"
  ON traces FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own traces"
  ON traces FOR DELETE USING (auth.uid() = user_id);

-- spans
ALTER TABLE spans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own spans"
  ON spans FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own spans"
  ON spans FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own spans"
  ON spans FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own spans"
  ON spans FOR DELETE USING (auth.uid() = user_id);

-- feedback
ALTER TABLE feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own feedback"
  ON feedback FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own feedback"
  ON feedback FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own feedback"
  ON feedback FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can delete own feedback"
  ON feedback FOR DELETE USING (auth.uid() = user_id);
