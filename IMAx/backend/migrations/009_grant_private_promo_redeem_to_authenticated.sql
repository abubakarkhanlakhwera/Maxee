-- Migration: 009_grant_private_promo_redeem_to_authenticated
-- Feature: Analytics entitlement promo redemption
-- Target: Supabase PostgreSQL
--
-- The public RPC wrapper is SECURITY INVOKER and calls the private helper.
-- Authenticated callers need minimal private schema/function privileges for
-- that wrapper call to resolve, while anon remains blocked.

GRANT USAGE ON SCHEMA private TO authenticated;

GRANT EXECUTE ON FUNCTION private.redeem_promo_code_grant(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) TO authenticated;

REVOKE ALL ON FUNCTION private.redeem_promo_code_grant(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) FROM anon;

REVOKE ALL ON FUNCTION private.redeem_promo_code_grant(
  TEXT, UUID, TEXT, UUID, TEXT, TEXT, JSONB
) FROM PUBLIC;
