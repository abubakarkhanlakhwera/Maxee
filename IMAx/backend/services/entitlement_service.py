"""Feature entitlement checks for launch-gated analytics surfaces."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Any

from fastapi import Depends, HTTPException, status

from config.settings import settings
from services.auth_middleware import get_current_user
from services.database_service import get_db
from services.supabase_service import get_supabase_for_user

logger = logging.getLogger(__name__)

ANALYTICS_FEATURE_KEY = "analytics"
LOCKED_ERROR = {
    "code": "ANALYTICS_LOCKED",
    "featureKey": ANALYTICS_FEATURE_KEY,
    "message": "Analytics access requires an active user-bound code.",
}


def _parse_json_object(raw_value: Any) -> dict[str, Any]:
    if not raw_value:
        return {}
    if isinstance(raw_value, dict):
        return raw_value
    if isinstance(raw_value, str):
        try:
            parsed = json.loads(raw_value)
        except json.JSONDecodeError:
            return {}
        return parsed if isinstance(parsed, dict) else {}
    return {}


def _parse_datetime(value: Any) -> datetime | None:
    if not isinstance(value, str) or not value:
        return None
    try:
        return datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return None


def _is_active_window(starts_at: Any = None, expires_at: Any = None) -> bool:
    now = datetime.now(timezone.utc)
    parsed_start = _parse_datetime(starts_at)
    parsed_expiry = _parse_datetime(expires_at)
    if parsed_start and parsed_start > now:
        return False
    if parsed_expiry and parsed_expiry <= now:
        return False
    return True


def _normalize_entitlement_row(row: dict[str, Any]) -> dict[str, Any]:
    expires_at = row.get("expires_at")
    starts_at = row.get("starts_at")
    is_active = bool(row.get("is_active", True)) and _is_active_window(starts_at, expires_at)
    return {
        "hasAccess": is_active,
        "redeemed": is_active,
        "featureKey": row.get("feature_key") or ANALYTICS_FEATURE_KEY,
        "source": row.get("source") or "promo_code",
        "promoCode": row.get("promo_code"),
        "promoCodeId": row.get("promo_code_id"),
        "redeemedAt": row.get("created_at") or row.get("redeemed_at"),
        "startsAt": starts_at,
        "expiresAt": expires_at,
        "message": "Analytics access active." if is_active else "Analytics access is inactive.",
    }


def _local_entitlement_from_extra(extra: dict[str, Any]) -> dict[str, Any] | None:
    entitlements = extra.get("entitlements")
    analytics = entitlements.get(ANALYTICS_FEATURE_KEY) if isinstance(entitlements, dict) else None
    if isinstance(analytics, dict):
        status_row = _normalize_entitlement_row(
            {
                "feature_key": analytics.get("feature_key") or ANALYTICS_FEATURE_KEY,
                "source": analytics.get("source") or "local_cache",
                "promo_code": analytics.get("promo_code") or analytics.get("code"),
                "promo_code_id": analytics.get("promo_code_id"),
                "created_at": analytics.get("redeemed_at") or analytics.get("created_at"),
                "starts_at": analytics.get("starts_at"),
                "expires_at": analytics.get("expires_at"),
                "is_active": analytics.get("is_active", True),
            }
        )
        if status_row["hasAccess"]:
            return status_row

    return None


async def get_cached_analytics_entitlement(user_id: str) -> dict[str, Any]:
    db = get_db()
    settings_row = await db.get_or_create_settings(user_id=user_id)
    extra = _parse_json_object(settings_row.get("extra_settings"))
    cached = _local_entitlement_from_extra(extra)
    if cached:
        return cached
    return {
        "hasAccess": False,
        "redeemed": False,
        "featureKey": ANALYTICS_FEATURE_KEY,
        "source": None,
        "promoCode": None,
        "promoCodeId": None,
        "redeemedAt": None,
        "startsAt": None,
        "expiresAt": None,
        "message": "Analytics access is locked.",
    }


async def get_analytics_entitlement_status(user: dict[str, Any]) -> dict[str, Any]:
    """Return the effective analytics entitlement for an authenticated user.

    Supabase is authoritative when configured. The desktop app queries with the
    signed-in user's access token so RLS enforces per-user isolation. Local
    SQLite is a cache for offline display and old promo-flow compatibility.
    """
    user_id = user["user_id"]
    access_token = user.get("access_token") or ""
    if settings.supabase_url and settings.supabase_anon_key and access_token:
        try:
            client = get_supabase_for_user(access_token)
            response = (
                client.table("user_feature_entitlements")
                .select(
                    "feature_key,is_active,starts_at,expires_at,source,"
                    "promo_code_id,created_at"
                )
                .eq("user_id", user_id)
                .eq("feature_key", ANALYTICS_FEATURE_KEY)
                .eq("is_active", True)
                .execute()
            )
            rows = response.data if isinstance(response.data, list) else []
            for row in rows:
                if isinstance(row, dict):
                    normalized = _normalize_entitlement_row(row)
                    if normalized["hasAccess"]:
                        return normalized
        except Exception as exc:
            logger.warning("Supabase entitlement status check failed: %s", exc)

    return await get_cached_analytics_entitlement(user_id)


async def cache_analytics_entitlement(
    user_id: str,
    *,
    promo_code: str | None,
    promo_code_id: str | None = None,
    redeemed_at: str | None = None,
    expires_at: str | None = None,
    message: str | None = None,
) -> dict[str, Any]:
    db = get_db()
    settings_row = await db.get_or_create_settings(user_id=user_id)
    extra = _parse_json_object(settings_row.get("extra_settings"))
    entitlements = extra.get("entitlements")
    if not isinstance(entitlements, dict):
        entitlements = {}

    timestamp = redeemed_at or datetime.now(timezone.utc).isoformat()
    entitlements[ANALYTICS_FEATURE_KEY] = {
        "feature_key": ANALYTICS_FEATURE_KEY,
        "is_active": True,
        "source": "supabase",
        "promo_code": promo_code,
        "promo_code_id": promo_code_id,
        "redeemed_at": timestamp,
        "expires_at": expires_at,
        "message": message or "Analytics access active.",
    }
    extra["entitlements"] = entitlements
    extra["promo"] = {
        "code": promo_code,
        "redeemed_at": timestamp,
        "expires_at": expires_at,
        "message": message or "Analytics access active.",
        "source": "supabase",
        "feature_key": ANALYTICS_FEATURE_KEY,
    }
    await db.update_settings({"extra_settings": extra}, user_id=user_id)
    return await get_cached_analytics_entitlement(user_id)


async def require_analytics_entitlement(
    user: dict[str, Any] = Depends(get_current_user),
) -> dict[str, Any]:
    entitlement = await get_analytics_entitlement_status(user)
    if not entitlement.get("hasAccess"):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=LOCKED_ERROR,
        )
    return user
