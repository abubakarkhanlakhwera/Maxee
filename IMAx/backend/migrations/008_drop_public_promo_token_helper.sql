-- Migration: 008_drop_public_promo_token_helper
-- Feature: Remove unused public SECURITY DEFINER promo helper
-- Target: Supabase PostgreSQL

DROP FUNCTION IF EXISTS public.promo_token_is_valid(TEXT);
