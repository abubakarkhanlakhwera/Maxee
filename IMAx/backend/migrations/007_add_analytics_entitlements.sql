-- Migration: 007_add_analytics_entitlements
-- Feature: Launch-ready analytics entitlement control
-- Target: Supabase PostgreSQL
--
-- Apply only after inspecting the live Supabase project schema. This file is
-- intentionally idempotent for iterative review in the SQL editor or MCP.

-- ============================================================
-- 1. Promo metadata for user-bound analytics grants
-- ============================================================
ALTER TABLE public.promo_codes
  ADD COLUMN IF NOT EXISTS feature_key TEXT NOT NULL DEFAULT 'analytics',
  ADD COLUMN IF NOT EXISTS assigned_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS assigned_email TEXT,
  ADD COLUMN IF NOT EXISTS grant_duration_days INTEGER,
  ADD COLUMN IF NOT EXISTS grant_expires_at TIMESTAMPTZ;

ALTER TABLE public.promo_codes
  DROP CONSTRAINT IF EXISTS promo_codes_feature_key_check;

ALTER TABLE public.promo_codes
  ADD CONSTRAINT promo_codes_feature_key_check
  CHECK (feature_key = 'analytics');

CREATE INDEX IF NOT EXISTS idx_promo_codes_feature_key
  ON public.promo_codes(feature_key);

CREATE INDEX IF NOT EXISTS idx_promo_codes_assigned_user_id
  ON public.promo_codes(assigned_user_id);

CREATE INDEX IF NOT EXISTS idx_promo_codes_assigned_email
  ON public.promo_codes(lower(assigned_email));

-- ============================================================
-- 2. User feature entitlements
-- ============================================================
CREATE TABLE IF NOT EXISTS public.user_feature_entitlements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  feature_key TEXT NOT NULL DEFAULT 'analytics',
  is_active BOOLEAN NOT NULL DEFAULT true,
  starts_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ,
  source TEXT NOT NULL DEFAULT 'promo_code',
  promo_code_id UUID REFERENCES public.promo_codes(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT user_feature_entitlements_feature_key_check
    CHECK (feature_key = 'analytics'),
  CONSTRAINT user_feature_entitlements_user_feature_unique
    UNIQUE (user_id, feature_key)
);

CREATE INDEX IF NOT EXISTS idx_user_feature_entitlements_user_feature
  ON public.user_feature_entitlements(user_id, feature_key);

CREATE INDEX IF NOT EXISTS idx_user_feature_entitlements_active_window
  ON public.user_feature_entitlements(feature_key, is_active, starts_at, expires_at);

-- ============================================================
-- 3. Redemption audit fields
-- ============================================================
ALTER TABLE public.promo_redemptions
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS feature_key TEXT NOT NULL DEFAULT 'analytics';

ALTER TABLE public.promo_redemptions
  DROP CONSTRAINT IF EXISTS promo_redemptions_feature_key_check;

ALTER TABLE public.promo_redemptions
  ADD CONSTRAINT promo_redemptions_feature_key_check
  CHECK (feature_key = 'analytics');

CREATE INDEX IF NOT EXISTS idx_promo_redemptions_user_feature
  ON public.promo_redemptions(user_id, feature_key);

-- ============================================================
-- 4. RLS for entitlement and promo surfaces
-- ============================================================
ALTER TABLE public.user_feature_entitlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promo_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promo_redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_flow_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own feature entitlements"
  ON public.user_feature_entitlements;
CREATE POLICY "Users can view own feature entitlements"
  ON public.user_feature_entitlements
  FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view own promo redemptions"
  ON public.promo_redemptions;
CREATE POLICY "Users can view own promo redemptions"
  ON public.promo_redemptions
  FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "No direct promo code access"
  ON public.promo_codes;
CREATE POLICY "No direct promo code access"
  ON public.promo_codes
  FOR ALL
  USING (false)
  WITH CHECK (false);

DROP POLICY IF EXISTS "No direct user flow event access"
  ON public.user_flow_events;
CREATE POLICY "No direct user flow event access"
  ON public.user_flow_events
  FOR ALL
  USING (false)
  WITH CHECK (false);

-- Service-role clients bypass RLS for admin reads, code creation, and
-- flow logging. Desktop redemption uses the public RPC wrapper below.

-- ============================================================
-- 5. Harden old promo functions and define entitlement RPC
-- ============================================================
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

DROP FUNCTION IF EXISTS public.redeem_promo_code(TEXT, TEXT, TEXT);
DROP FUNCTION IF EXISTS public.redeem_promo_code(TEXT, UUID, TEXT, TEXT, JSONB);

DO $$
BEGIN
  IF to_regprocedure('public.promo_token_is_valid(text)') IS NOT NULL THEN
    REVOKE EXECUTE ON FUNCTION public.promo_token_is_valid(TEXT)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.promo_token_is_valid(TEXT)
      TO service_role;
  END IF;

  IF to_regprocedure('public.set_updated_at_timestamp()') IS NOT NULL THEN
    ALTER FUNCTION public.set_updated_at_timestamp()
      SET search_path = '';
  END IF;

  IF to_regprocedure('public.tg_set_updated_at()') IS NOT NULL THEN
    ALTER FUNCTION public.tg_set_updated_at()
      SET search_path = '';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION private.redeem_promo_code_grant(
  p_code TEXT,
  p_user_id UUID DEFAULT NULL,
  p_user_email TEXT DEFAULT NULL,
  p_flow_session_id UUID DEFAULT NULL,
  p_path TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  promo_code TEXT,
  promo_code_id UUID,
  feature_key TEXT,
  entitlement_expires_at TIMESTAMPTZ
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_code TEXT := upper(regexp_replace(trim(coalesce(p_code, '')), '\s+', '', 'g'));
  v_now TIMESTAMPTZ := now();
  v_promo public.promo_codes%ROWTYPE;
  v_max_redemptions INTEGER;
  v_redemption_count INTEGER;
  v_entitlement_expires_at TIMESTAMPTZ;
  v_metadata JSONB := coalesce(p_metadata, '{}'::jsonb);
  v_auth_user_id UUID := auth.uid();
  v_auth_email TEXT := nullif(auth.jwt() ->> 'email', '');
  v_effective_email TEXT := nullif(trim(coalesce(auth.jwt() ->> 'email', p_user_email, '')), '');
BEGIN
  IF v_code = '' THEN
    RETURN QUERY SELECT false, 'Promo code is required.', NULL::TEXT,
      NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_auth_user_id IS NULL THEN
    RETURN QUERY SELECT false, 'Sign in is required before redeeming a code.', NULL::TEXT,
      NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF p_user_id IS NULL OR p_user_id <> v_auth_user_id THEN
    RETURN QUERY SELECT false, 'Promo code user does not match the signed-in user.', NULL::TEXT,
      NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_auth_email IS NOT NULL
     AND p_user_email IS NOT NULL
     AND lower(v_auth_email) <> lower(p_user_email) THEN
    RETURN QUERY SELECT false, 'Promo code email does not match the signed-in user.', NULL::TEXT,
      NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  SELECT *
    INTO v_promo
    FROM public.promo_codes
   WHERE code = v_code
   ORDER BY created_at ASC
   LIMIT 1
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN QUERY SELECT false, 'Promo code is invalid.', NULL::TEXT,
      NULL::UUID, NULL::TEXT, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF NOT coalesce(v_promo.is_active, false) THEN
    RETURN QUERY SELECT false, 'Promo code is disabled.', v_promo.code,
      v_promo.id, v_promo.feature_key, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_promo.starts_at IS NOT NULL AND v_promo.starts_at > v_now THEN
    RETURN QUERY SELECT false, 'Promo code is not active yet.', v_promo.code,
      v_promo.id, v_promo.feature_key, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_promo.expires_at IS NOT NULL AND v_promo.expires_at <= v_now THEN
    RETURN QUERY SELECT false, 'Promo code has expired.', v_promo.code,
      v_promo.id, v_promo.feature_key, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_max_redemptions := coalesce(v_promo.max_redemptions, v_promo.max_uses);
  v_redemption_count := greatest(
    coalesce(v_promo.redemption_count, 0),
    coalesce(v_promo.used_count, 0)
  );

  IF v_max_redemptions IS NOT NULL AND v_redemption_count >= v_max_redemptions THEN
    RETURN QUERY SELECT false, 'Promo code has reached its redemption limit.',
      v_promo.code, v_promo.id, v_promo.feature_key, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_promo.assigned_user_id IS NOT NULL
     AND v_promo.assigned_user_id <> v_auth_user_id THEN
    RETURN QUERY SELECT false, 'Promo code is assigned to a different user.',
      v_promo.code, v_promo.id, v_promo.feature_key, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  IF v_promo.assigned_email IS NOT NULL
     AND lower(v_promo.assigned_email) <> lower(coalesce(v_effective_email, '')) THEN
    RETURN QUERY SELECT false, 'Promo code is assigned to a different email.',
      v_promo.code, v_promo.id, v_promo.feature_key, NULL::TIMESTAMPTZ;
    RETURN;
  END IF;

  v_entitlement_expires_at := coalesce(
    v_promo.grant_expires_at,
    CASE
      WHEN v_promo.grant_duration_days IS NOT NULL
        THEN v_now + make_interval(days => v_promo.grant_duration_days)
      ELSE NULL
    END
  );

  UPDATE public.promo_codes
     SET redemption_count = coalesce(redemption_count, 0) + 1,
         used_count = coalesce(used_count, 0) + 1,
         updated_at = v_now
   WHERE id = v_promo.id;

  INSERT INTO public.promo_redemptions (
    promo_code_id,
    session_id,
    user_agent,
    access_token,
    promo_code,
    flow_session_id,
    path,
    metadata,
    user_id,
    feature_key,
    expires_at
  )
  VALUES (
    v_promo.id,
    coalesce(p_flow_session_id::TEXT, v_auth_user_id::TEXT),
    p_user_agent,
    gen_random_uuid()::TEXT,
    v_promo.code,
    p_flow_session_id,
    coalesce(p_path, '/desktop'),
    v_metadata,
    v_auth_user_id,
    v_promo.feature_key,
    coalesce(v_entitlement_expires_at, v_now + interval '30 days')
  );

  IF v_promo.feature_key = 'analytics' THEN
    INSERT INTO public.user_feature_entitlements (
      user_id,
      feature_key,
      is_active,
      starts_at,
      expires_at,
      source,
      promo_code_id,
      created_at,
      updated_at
    )
    VALUES (
      v_auth_user_id,
      v_promo.feature_key,
      true,
      v_now,
      v_entitlement_expires_at,
      'promo_code',
      v_promo.id,
      v_now,
      v_now
    )
    ON CONFLICT (user_id, feature_key)
    DO UPDATE SET
      is_active = true,
      starts_at = excluded.starts_at,
      expires_at = excluded.expires_at,
      source = excluded.source,
      promo_code_id = excluded.promo_code_id,
      updated_at = excluded.updated_at;
  END IF;

  INSERT INTO public.user_flow_events (
    session_id,
    event_type,
    path,
    flow_session_id,
    event_name,
    promo_code,
    metadata
  )
  VALUES (
    coalesce(p_flow_session_id::TEXT, v_auth_user_id::TEXT),
    'promo_redeemed',
    coalesce(p_path, '/desktop'),
    p_flow_session_id,
    'promo_redeemed',
    v_promo.code,
    v_metadata || jsonb_build_object(
      'feature_key', v_promo.feature_key,
      'user_id', v_auth_user_id
    )
  );

  RETURN QUERY SELECT true, 'Analytics access activated.', v_promo.code,
    v_promo.id, v_promo.feature_key, v_entitlement_expires_at;
END;
$$;

REVOKE EXECUTE ON FUNCTION private.redeem_promo_code_grant(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION private.redeem_promo_code_grant(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.redeem_promo_code(
  p_code TEXT,
  p_user_id UUID DEFAULT NULL,
  p_user_email TEXT DEFAULT NULL,
  p_flow_session_id UUID DEFAULT NULL,
  p_path TEXT DEFAULT NULL,
  p_user_agent TEXT DEFAULT NULL,
  p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
  success BOOLEAN,
  message TEXT,
  promo_code TEXT,
  promo_code_id UUID,
  feature_key TEXT,
  entitlement_expires_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT *
    FROM private.redeem_promo_code_grant(
      p_code,
      p_user_id,
      p_user_email,
      p_flow_session_id,
      p_path,
      p_user_agent,
      p_metadata
    );
$$;

REVOKE EXECUTE ON FUNCTION public.redeem_promo_code(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.redeem_promo_code(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) TO authenticated, service_role;
