"""Cost and usage logging router — SQLite-first comprehensive analytics."""

import logging
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Query
from typing import Optional
from services.database_service import get_db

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
):
    """Get cost logs with filtering."""
    db = get_db()
    logs = await db.list_cost_logs(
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
async def get_usage_summary():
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
        logs = await db.list_cost_logs(
            from_date=start_date,
            limit=10000,
            offset=0,
        )
        # Filter to successful only
        logs = [l for l in logs if l.get("success") == 1]

        total_input = sum(l.get("input_tokens", 0) or 0 for l in logs)
        total_output = sum(l.get("output_tokens", 0) or 0 for l in logs)
        total_cost = sum(float(l.get("cost_usd", 0) or 0) for l in logs)
        avg_latency = (
            sum(l.get("latency_ms", 0) or 0 for l in logs) / len(logs)
            if logs
            else 0
        )

        models_used = {}
        provider_breakdown = {}
        for l in logs:
            m = l.get("model", "unknown")
            models_used[m] = models_used.get(m, 0) + 1

            prov = l.get("session_mode") or l.get("provider_key") or "unknown"
            if prov not in provider_breakdown:
                provider_breakdown[prov] = {
                    "requests": 0,
                    "cost_usd": 0,
                    "tokens": 0,
                }
            provider_breakdown[prov]["requests"] += 1
            provider_breakdown[prov]["cost_usd"] += float(l.get("cost_usd", 0) or 0)
            provider_breakdown[prov]["tokens"] += (
                (l.get("input_tokens", 0) or 0) + (l.get("output_tokens", 0) or 0)
            )

        summary[period_name] = {
            "total_requests": len(logs),
            "total_input_tokens": total_input,
            "total_output_tokens": total_output,
            "total_cost_usd": round(total_cost, 6),
            "avg_latency_ms": round(avg_latency, 1),
            "models_used": models_used,
            "provider_breakdown": provider_breakdown,
        }

    return summary


@router.get("/daily")
async def get_daily_costs(days: int = Query(30, le=365)):
    """Get daily cost breakdown for charting."""
    db = get_db()
    start_date = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

    logs = await db.list_cost_logs(
        from_date=start_date,
        limit=50000,
        offset=0,
    )
    # Filter to successful
    logs = [l for l in logs if l.get("success") == 1]

    # Group by day
    daily = {}
    for l in logs:
        day = l["created_at"][:10]
        if day not in daily:
            daily[day] = {
                "date": day,
                "cost_usd": 0,
                "requests": 0,
                "input_tokens": 0,
                "output_tokens": 0,
            }
        daily[day]["cost_usd"] += float(l.get("cost_usd", 0) or 0)
        daily[day]["requests"] += 1
        daily[day]["input_tokens"] += l.get("input_tokens", 0) or 0
        daily[day]["output_tokens"] += l.get("output_tokens", 0) or 0

    return {"daily": list(daily.values())}


@router.get("/models")
async def get_model_usage():
    """Get usage breakdown by model."""
    db = get_db()
    logs = await db.list_cost_logs(limit=50000, offset=0)
    # Filter to successful
    logs = [l for l in logs if l.get("success") == 1]

    models = {}
    for l in logs:
        prov = l.get("session_mode") or l.get("provider_key") or "unknown"
        m = l.get("model", "unknown")
        key = f"{prov}/{m}"
        if key not in models:
            models[key] = {
                "provider": prov,
                "model": m,
                "requests": 0,
                "total_cost_usd": 0,
                "total_input_tokens": 0,
                "total_output_tokens": 0,
            }
        models[key]["requests"] += 1
        models[key]["total_cost_usd"] += float(l.get("cost_usd", 0) or 0)
        models[key]["total_input_tokens"] += l.get("input_tokens", 0) or 0
        models[key]["total_output_tokens"] += l.get("output_tokens", 0) or 0

    return {"models": list(models.values())}
