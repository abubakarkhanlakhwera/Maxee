"""Promo code redemption endpoints (desktop app)."""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from config.settings import settings
from services.auth_middleware import get_current_user
from services.entitlement_service import (
    ANALYTICS_FEATURE_KEY,
    cache_analytics_entitlement,
    get_analytics_entitlement_status,
)
from services.supabase_service import get_supabase_for_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/promo", tags=["promo"])


class RedeemPromoRequest(BaseModel):
    code: str


def _normalize_code(raw_code: str) -> str:
    return "".join(raw_code.strip().upper().split())


def _get_supabase_client(access_token: str):
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(
            400,
            "Supabase is not configured on this server.",
        )
    if not access_token:
        raise HTTPException(401, "Sign in is required before redeeming a code.")

    try:
        client = get_supabase_for_user(access_token)
    except Exception:
        raise HTTPException(502, "Unable to connect to Supabase.")
    return client


@router.get("/status")
async def get_promo_status(user: dict = Depends(get_current_user)):
    entitlement = await get_analytics_entitlement_status(user)
    return {
        "redeemed": bool(entitlement.get("hasAccess")),
        "hasAccess": bool(entitlement.get("hasAccess")),
        "featureKey": entitlement.get("featureKey") or ANALYTICS_FEATURE_KEY,
        "promoCode": entitlement.get("promoCode"),
        "promoCodeId": entitlement.get("promoCodeId"),
        "redeemedAt": entitlement.get("redeemedAt"),
        "startsAt": entitlement.get("startsAt"),
        "expiresAt": entitlement.get("expiresAt"),
        "source": entitlement.get("source"),
        "message": entitlement.get("message"),
    }


@router.post("/redeem")
async def redeem_promo(
    body: RedeemPromoRequest,
    request: Request,
    user: dict = Depends(get_current_user),
):
    code = _normalize_code(body.code or "")
    if not code:
        raise HTTPException(400, "Promo code is required.")

    client = _get_supabase_client(user.get("access_token") or "")
    flow_session_id = str(uuid.uuid4())
    user_agent = request.headers.get("user-agent") or None
    metadata = {
        "source": "desktop_app",
        "user_id": user.get("user_id"),
        "feature_key": ANALYTICS_FEATURE_KEY,
    }

    try:
        response = client.rpc(
            "redeem_promo_code",
            {
                "p_code": code,
                "p_user_id": user.get("user_id"),
                "p_user_email": user.get("email") or None,
                "p_flow_session_id": flow_session_id,
                "p_path": "/desktop",
                "p_user_agent": user_agent,
                "p_metadata": metadata,
            },
        ).execute()
    except Exception as exc:
        logger.warning("Promo redemption failed: %s", exc)
        raise HTTPException(502, "Unable to validate promo code right now.")

    data = response.data
    row = None
    if isinstance(data, list) and data:
        row = data[0]
    elif isinstance(data, dict):
        row = data

    if not isinstance(row, dict):
        raise HTTPException(502, "Unexpected promo validation response.")

    success = bool(row.get("success"))
    message = (
        row.get("message")
        if isinstance(row.get("message"), str)
        else "Promo validation complete."
    )
    promo_code = (
        row.get("promo_code")
        if isinstance(row.get("promo_code"), str)
        else (code if success else None)
    )
    feature_key = (
        row.get("feature_key")
        if isinstance(row.get("feature_key"), str)
        else ANALYTICS_FEATURE_KEY
    )
    expires_at = row.get("entitlement_expires_at") or row.get("expires_at")
    promo_code_id = row.get("promo_code_id")

    redeemed_at = None
    if success:
        redeemed_at = datetime.now(timezone.utc).isoformat()
        if feature_key == ANALYTICS_FEATURE_KEY:
            await cache_analytics_entitlement(
                user["user_id"],
                promo_code=promo_code,
                promo_code_id=promo_code_id if isinstance(promo_code_id, str) else None,
                redeemed_at=redeemed_at,
                expires_at=expires_at if isinstance(expires_at, str) else None,
                message=message,
            )

    return {
        "success": success,
        "message": message,
        "promoCode": promo_code if success else None,
        "featureKey": feature_key if success else None,
        "hasAccess": bool(success and feature_key == ANALYTICS_FEATURE_KEY),
        "redeemedAt": redeemed_at,
        "expiresAt": expires_at if success else None,
    }
