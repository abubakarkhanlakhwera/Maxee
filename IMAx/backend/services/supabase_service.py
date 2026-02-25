"""Supabase client service — connection factory and user-scoped clients."""

import logging
from typing import Optional
from supabase import create_client, Client
from config.settings import settings

logger = logging.getLogger(__name__)

_client: Client | None = None


def create_supabase_client(url: str, key: str) -> Client:
    """Create a new Supabase client with the given URL and key."""
    return create_client(url, key)


def get_supabase() -> Client:
    """Get or create default Supabase client from env settings."""
    global _client
    if _client is None:
        if not settings.supabase_url or not settings.supabase_anon_key:
            raise RuntimeError(
                "Supabase not configured. Set SUPABASE_URL and SUPABASE_ANON_KEY."
            )
        _client = create_client(
            settings.supabase_url,
            settings.supabase_service_role_key or settings.supabase_anon_key,
        )
    return _client


def get_supabase_for_user(access_token: str) -> Client:
    """Get Supabase client authenticated as a specific user via access token.
    Sets both the gotrue session and the PostgREST auth header so RLS policies activate."""
    url = settings.supabase_url
    key = settings.supabase_anon_key
    if not url or not key:
        raise RuntimeError("Supabase not configured")
    client = create_client(url, key)
    # Set gotrue session for auth state
    try:
        client.auth.set_session(access_token, "")
    except Exception as e:
        logger.debug("set_session fallback: %s", e)
    # Explicitly set auth token on PostgREST client for RLS enforcement
    client.postgrest.auth(access_token)
    return client


def get_supabase_from_settings(url: str, key: str) -> Optional[Client]:
    """
    Create a Supabase client from user-provided settings (stored in SQLite).
    Returns None if connection fails.
    """
    try:
        client = create_client(url, key)
        return client
    except Exception as e:
        logger.warning(f"Failed to create Supabase client: {e}")
        return None


async def test_supabase_connection(url: str, key: str) -> dict:
    """Test a Supabase connection and return status."""
    try:
        client = create_client(url, key)
        # Try a simple operation to verify connectivity
        client.table("conversations").select("id").limit(1).execute()
        return {"connected": True, "url": url}
    except Exception as e:
        return {"connected": False, "error": str(e), "url": url}
