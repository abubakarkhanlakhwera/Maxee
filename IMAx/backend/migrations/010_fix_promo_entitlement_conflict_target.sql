-- Migration: 010_fix_promo_entitlement_conflict_target
-- Feature: Analytics entitlement promo redemption
-- Target: Supabase PostgreSQL
--
-- In PL/pgSQL, the RETURN TABLE column `feature_key` is also a variable.
-- Referencing `ON CONFLICT (user_id, feature_key)` is ambiguous, so use the
-- named unique constraint instead.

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
    ON CONFLICT ON CONSTRAINT user_feature_entitlements_user_feature_unique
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
