-- Migration: 002_enable_rls
-- Feature: 001-offline-db-sync (T036)
-- Description: Enable Row Level Security on all IMAx tables.
--              Policies enforce auth.uid() = user_id for all operations,
--              ensuring each user can only access their own data.
-- Target: Supabase PostgreSQL (run via Supabase SQL Editor or CLI)

-- ============================================================
-- conversations
-- ============================================================
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own conversations"
  ON conversations FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own conversations"
  ON conversations FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own conversations"
  ON conversations FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own conversations"
  ON conversations FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- messages
-- ============================================================
ALTER TABLE messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own messages"
  ON messages FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own messages"
  ON messages FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own messages"
  ON messages FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own messages"
  ON messages FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- system_prompts
-- ============================================================
ALTER TABLE system_prompts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own system_prompts"
  ON system_prompts FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own system_prompts"
  ON system_prompts FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own system_prompts"
  ON system_prompts FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own system_prompts"
  ON system_prompts FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- provider_configs
-- ============================================================
ALTER TABLE provider_configs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own provider_configs"
  ON provider_configs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own provider_configs"
  ON provider_configs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own provider_configs"
  ON provider_configs FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own provider_configs"
  ON provider_configs FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- cost_logs
-- ============================================================
ALTER TABLE cost_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own cost_logs"
  ON cost_logs FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own cost_logs"
  ON cost_logs FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- cost_logs are immutable: no UPDATE or DELETE policies

-- ============================================================
-- api_key_pool
-- ============================================================
ALTER TABLE api_key_pool ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own api_key_pool"
  ON api_key_pool FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own api_key_pool"
  ON api_key_pool FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own api_key_pool"
  ON api_key_pool FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own api_key_pool"
  ON api_key_pool FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================================
-- user_settings
-- ============================================================
ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own user_settings"
  ON user_settings FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own user_settings"
  ON user_settings FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own user_settings"
  ON user_settings FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- user_settings should not be deletable via RLS
