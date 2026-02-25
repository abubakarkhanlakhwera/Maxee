-- Migration: 004_add_modes_table.sql (Supabase)
-- Feature: 002-cluely-parity — Contextual mode system

-- New modes table
CREATE TABLE IF NOT EXISTS modes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    system_prompt_id UUID REFERENCES system_prompts(id) ON DELETE SET NULL,
    quick_actions JSONB NOT NULL DEFAULT '[]'::jsonb,
    is_built_in BOOLEAN NOT NULL DEFAULT false,
    is_active BOOLEAN NOT NULL DEFAULT true,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE modes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own modes"
    ON modes FOR SELECT
    USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can create their own modes"
    ON modes FOR INSERT
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own modes"
    ON modes FOR UPDATE
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete their own modes"
    ON modes FOR DELETE
    USING ((SELECT auth.uid()) = user_id);

-- Add mode column to conversations
ALTER TABLE conversations ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'general';

-- Add mode column to system_prompts
ALTER TABLE system_prompts ADD COLUMN IF NOT EXISTS mode TEXT DEFAULT 'general';

-- Index
CREATE INDEX IF NOT EXISTS idx_modes_user_id ON modes(user_id);
