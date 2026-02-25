"""Cost and usage logging router — SQLite-first comprehensive analytics."""

import logging
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query
from typing import Optional
from services.database_service import get_db
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/logs", tags=["logs"])


@router.get("/costs")
async def get_cost_logs(
    limit: int = Query(100, le=1000),
    offset: int = 0,
    provider: Optional[str] = None,
    model: Optional[str] = None,
    success: Optional[bool] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    user: dict = Depends(get_current_user),
):
    """Get cost logs with filtering."""
    db = get_db()
    logs = await db.list_cost_logs(
        user_id=user["user_id"],
        provider_key=provider,
        model=model,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
    )
    # Apply success filter in-memory (not in DB query)
    if success is not None:
        target = 1 if success else 0
        logs = [l for l in logs if l.get("success") == target]
    return {"logs": logs, "count": len(logs)}


@router.get("/summary")
async def get_usage_summary(user: dict = Depends(get_current_user)):
    """Get comprehensive usage summary — today, week, month, all-time."""
    db = get_db()
    now = datetime.now(timezone.utc)

    periods = {
        "today": now.replace(hour=0, minute=0, second=0, microsecond=0).isoformat(),
        "this_week": (now - timedelta(days=now.weekday())).replace(
            hour=0, minute=0, second=0, microsecond=0
        ).isoformat(),
        "this_month": now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat(),
        "all_time": "2020-01-01T00:00:00+00:00",
    }

    summary = {}
    for period_name, start_date in periods.items():
        summary[period_name] = await db.get_cost_summary(start_date, user_id=user["user_id"])

    return summary


@router.get("/daily")
async def get_daily_costs(days: int = Query(30, le=365), user: dict = Depends(get_current_user)):
    """Get daily cost breakdown for charting."""
    db = get_db()
    start_date = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()
    daily = await db.get_daily_cost_breakdown(start_date, user_id=user["user_id"])
    return {"daily": daily}


@router.get("/models")
async def get_model_usage(user: dict = Depends(get_current_user)):
    """Get usage breakdown by model."""
    db = get_db()
    models = await db.get_model_usage_breakdown(user_id=user["user_id"])
    return {"models": models}
