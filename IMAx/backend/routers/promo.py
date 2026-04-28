"""Promo code redemption endpoints (desktop app)."""

from __future__ import annotations

import json
import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel

from config.settings import settings
from services.auth_middleware import get_current_user
from services.database_service import get_db
from services.supabase_service import get_supabase_from_settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/promo", tags=["promo"])


class RedeemPromoRequest(BaseModel):
    code: str


def _normalize_code(raw_code: str) -> str:
    return "".join(raw_code.strip().upper().split())


def _parse_extra_settings(raw_value: object) -> dict:
    if not raw_value:
        return {}
    if isinstance(raw_value, dict):
        return raw_value
    if isinstance(raw_value, str):
        try:
            return json.loads(raw_value)
        except json.JSONDecodeError:
            return {}
    return {}


def _get_supabase_client():
    url = settings.supabase_url
    key = settings.supabase_service_role_key or settings.supabase_anon_key
    if not url or not key:
        raise HTTPException(400, "Supabase is not configured on this server.")

    client = get_supabase_from_settings(url, key)
    if not client:
        raise HTTPException(502, "Unable to connect to Supabase.")
    return client


@router.get("/status")
async def get_promo_status(user: dict = Depends(get_current_user)):
    db = get_db()
    settings_row = await db.get_or_create_settings(user_id=user["user_id"])
    extra = _parse_extra_settings(settings_row.get("extra_settings"))
    promo = extra.get("promo") if isinstance(extra.get("promo"), dict) else {}

    return {
        "redeemed": bool(promo.get("code")),
        "promoCode": promo.get("code"),
        "redeemedAt": promo.get("redeemed_at"),
        "message": promo.get("message"),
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

    client = _get_supabase_client()
    flow_session_id = str(uuid.uuid4())
    user_agent = request.headers.get("user-agent") or None
    metadata = {
        "source": "desktop_app",
        "user_id": user.get("user_id"),
    }

    try:
        response = client.rpc(
            "redeem_promo_code",
            {
                "p_code": code,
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

    redeemed_at = None
    if success:
        redeemed_at = datetime.now(timezone.utc).isoformat()
        db = get_db()
        settings_row = await db.get_or_create_settings(user_id=user["user_id"])
        extra = _parse_extra_settings(settings_row.get("extra_settings"))
        extra["promo"] = {
            "code": promo_code,
            "redeemed_at": redeemed_at,
            "message": message,
            "source": "supabase",
        }
        await db.update_settings({"extra_settings": extra}, user_id=user["user_id"])

    return {
        "success": success,
        "message": message,
        "promoCode": promo_code if success else None,
        "redeemedAt": redeemed_at,
    }
