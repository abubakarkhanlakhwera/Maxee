"""Supabase REST read helpers for serverless-safe direct reads.

These helpers query Supabase PostgREST with the current user's JWT so RLS
policies are respected. They are used by read-heavy routes on deployments
where local SQLite is ephemeral (e.g. Vercel).
"""

from __future__ import annotations

import json
from typing import Any, Optional

import httpx

from config.settings import settings


class SupabaseReadError(RuntimeError):
    """Raised when a Supabase REST read fails."""


async def select_rows(
    table: str,
    *,
    access_token: str,
    params: Optional[dict[str, Any]] = None,
) -> list[dict[str, Any]]:
    """Fetch rows from public.{table} via PostgREST."""
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise SupabaseReadError("Supabase is not configured")

    url = f"{settings.supabase_url.rstrip('/')}/rest/v1/{table}"
    headers = {
        "apikey": settings.supabase_anon_key,
        "Authorization": f"Bearer {access_token}",
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.get(url, headers=headers, params=params or {})

    if resp.status_code >= 400:
        detail = resp.text
        try:
            payload = resp.json()
            if isinstance(payload, dict):
                detail = payload.get("message") or payload.get("error") or detail
        except json.JSONDecodeError:
            pass
        raise SupabaseReadError(f"{table} read failed ({resp.status_code}): {detail}")

    data = resp.json()
    if not isinstance(data, list):
        raise SupabaseReadError(f"{table} read returned non-list payload")
    return data


async def upsert_row(
    table: str,
    *,
    access_token: str,
    data: dict[str, Any],
    on_conflict: str = "id",
) -> None:
    """Insert or upsert a single row into public.{table} via PostgREST."""
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise SupabaseReadError("Supabase is not configured")

    url = f"{settings.supabase_url.rstrip('/')}/rest/v1/{table}"
    headers = {
        "apikey": settings.supabase_anon_key,
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "Prefer": f"resolution=merge-duplicates,return=minimal",
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.post(
            url, headers=headers, json=data, params={"on_conflict": on_conflict}
        )

    if resp.status_code >= 400:
        detail = resp.text
        try:
            payload = resp.json()
            if isinstance(payload, dict):
                detail = payload.get("message") or payload.get("error") or detail
        except json.JSONDecodeError:
            pass
        raise SupabaseReadError(f"{table} upsert failed ({resp.status_code}): {detail}")


async def patch_rows(
    table: str,
    *,
    access_token: str,
    filters: dict[str, str],
    data: dict[str, Any],
) -> None:
    """PATCH rows matching filters in public.{table} via PostgREST."""
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise SupabaseReadError("Supabase is not configured")

    url = f"{settings.supabase_url.rstrip('/')}/rest/v1/{table}"
    headers = {
        "apikey": settings.supabase_anon_key,
        "Authorization": f"Bearer {access_token}",
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    async with httpx.AsyncClient(timeout=20.0) as client:
        resp = await client.patch(url, headers=headers, json=data, params=filters)

    if resp.status_code >= 400:
        detail = resp.text
        try:
            payload = resp.json()
            if isinstance(payload, dict):
                detail = payload.get("message") or payload.get("error") or detail
        except json.JSONDecodeError:
            pass
        raise SupabaseReadError(f"{table} patch failed ({resp.status_code}): {detail}")
