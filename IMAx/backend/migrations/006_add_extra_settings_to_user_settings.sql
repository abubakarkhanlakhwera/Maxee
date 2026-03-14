-- Migration 006: Add extra_settings JSON column to user_settings
-- Stores non-column settings (shortcuts, screenshot_config, custom_ai_providers, etc.)
-- Applied to Supabase: 2026-03-01

ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS extra_settings JSONB DEFAULT '{}';
