"""Cost and usage logging router — Supabase-first with SQLite fallback."""

import logging
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query, HTTPException
from typing import Optional
from services.database_service import get_db
from services.entitlement_service import require_analytics_entitlement
from services.supabase_read_service import select_rows, SupabaseReadError
from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/logs", tags=["logs"])


def _supabase_reads_enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


def _coerce_int(v) -> int:
    try:
        return int(v or 0)
    except (TypeError, ValueError):
        return 0


def _coerce_float(v) -> float:
    try:
        return float(v or 0.0)
    except (TypeError, ValueError):
        return 0.0


def _summary_from_logs(rows: list[dict]) -> dict:
    if not rows:
        return {
            "total_requests": 0,
            "total_input_tokens": 0,
            "total_output_tokens": 0,
            "total_cost_usd": 0.0,
            "avg_latency_ms": 0.0,
        }
    total_requests = len(rows)
    total_input = sum(_coerce_int(r.get("input_tokens")) for r in rows)
    total_output = sum(_coerce_int(r.get("output_tokens")) for r in rows)
    total_cost = sum(_coerce_float(r.get("cost_usd")) for r in rows)
    avg_latency = (
        sum(_coerce_float(r.get("latency_ms")) for r in rows) / total_requests
        if total_requests > 0 else 0.0
    )
    return {
        "total_requests": total_requests,
        "total_input_tokens": total_input,
        "total_output_tokens": total_output,
        "total_cost_usd": round(total_cost, 6),
        "avg_latency_ms": round(avg_latency, 1),
    }


@router.get("/costs")
async def get_cost_logs(
    limit: int = Query(100, le=1000),
    offset: int = 0,
    provider: Optional[str] = None,
    model: Optional[str] = None,
    success: Optional[bool] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    user: dict = Depends(require_analytics_entitlement),
):
    """Get cost logs with filtering."""
    if _supabase_reads_enabled():
        try:
            params = {
                "select": "*",
                "user_id": f"eq.{user['user_id']}",
                "order": "created_at.desc",
                "limit": str(limit),
                "offset": str(offset),
            }
            if provider:
                params["provider_key"] = f"eq.{provider}"
            if model:
                params["model"] = f"eq.{model}"
            if from_date:
                params["created_at"] = f"gte.{from_date}"
            if success is not None:
                params["success"] = f"eq.{str(success).lower()}"

            logs = await select_rows("cost_logs", access_token=user["access_token"], params=params)
            if to_date:
                logs = [row for row in logs if str(row.get("created_at", "")) <= to_date]

            return {"logs": logs, "count": len(logs)}
        except SupabaseReadError as e:
            logger.warning("Supabase get_cost_logs failed, falling back to SQLite: %s", e)

    db = get_db()
    logs = await db.get_cost_logs(
        user_id=user["user_id"],
        provider_key=provider,
        model=model,
        success=success,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
    )
    return {"logs": logs, "count": len(logs)}


@router.get("/summary")
async def get_usage_summary(user: dict = Depends(require_analytics_entitlement)):
    """Get comprehensive usage summary — today, week, month, all-time."""
    if _supabase_reads_enabled():
        try:
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "created_at,input_tokens,output_tokens,cost_usd,latency_ms,success",
                    "user_id": f"eq.{user['user_id']}",
                    "success": "eq.true",
                    "limit": "100000",
                    "order": "created_at.asc",
                },
            )

            now = datetime.now(timezone.utc)
            today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
            week_start = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
            month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

            def in_period(row: dict, start: datetime) -> bool:
                try:
                    ts = datetime.fromisoformat(str(row.get("created_at", "")).replace("Z", "+00:00"))
                    return ts >= start
                except ValueError:
                    return False

            return {
                "today": _summary_from_logs([row for row in rows if in_period(row, today_start)]),
                "this_week": _summary_from_logs([row for row in rows if in_period(row, week_start)]),
                "this_month": _summary_from_logs([row for row in rows if in_period(row, month_start)]),
                "all_time": _summary_from_logs(rows),
            }
        except SupabaseReadError as e:
            logger.warning("Supabase get_usage_summary failed, falling back to SQLite: %s", e)

    db = get_db()
    now = datetime.now(timezone.utc)
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    all_time_start = datetime(2000, 1, 1, tzinfo=timezone.utc)

    return {
        "today": await db.get_cost_summary(today_start.isoformat(), user_id=user["user_id"]),
        "this_week": await db.get_cost_summary(week_start.isoformat(), user_id=user["user_id"]),
        "this_month": await db.get_cost_summary(month_start.isoformat(), user_id=user["user_id"]),
        "all_time": await db.get_cost_summary(all_time_start.isoformat(), user_id=user["user_id"]),
    }


@router.get("/daily")
async def get_daily_costs(days: int = Query(30, le=365), user: dict = Depends(require_analytics_entitlement)):
    """Get daily cost breakdown for charting."""
    if _supabase_reads_enabled():
        try:
            start_dt = datetime.now(timezone.utc) - timedelta(days=days)
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "created_at,input_tokens,output_tokens,cost_usd,success",
                    "user_id": f"eq.{user['user_id']}",
                    "success": "eq.true",
                    "created_at": f"gte.{start_dt.isoformat()}",
                    "limit": "100000",
                    "order": "created_at.asc",
                },
            )

            grouped: dict[str, dict] = {}
            for row in rows:
                date_key = str(row.get("created_at", ""))[:10]
                if not date_key:
                    continue
                bucket = grouped.setdefault(
                    date_key,
                    {
                        "date": date_key,
                        "cost_usd": 0.0,
                        "requests": 0,
                        "input_tokens": 0,
                        "output_tokens": 0,
                    },
                )
                bucket["cost_usd"] += _coerce_float(row.get("cost_usd"))
                bucket["requests"] += 1
                bucket["input_tokens"] += _coerce_int(row.get("input_tokens"))
                bucket["output_tokens"] += _coerce_int(row.get("output_tokens"))

            daily = [grouped[key] for key in sorted(grouped.keys())]
            return {"daily": daily}
        except SupabaseReadError as e:
            logger.warning("Supabase get_daily_costs failed, falling back to SQLite: %s", e)

    db = get_db()
    start_dt = datetime.now(timezone.utc) - timedelta(days=days)
    daily = await db.get_daily_cost_breakdown(start_dt.isoformat(), user_id=user["user_id"])
    return {"daily": daily}


@router.get("/models")
async def get_model_usage(user: dict = Depends(require_analytics_entitlement)):
    """Get usage breakdown by model."""
    if _supabase_reads_enabled():
        try:
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "provider_key,model,input_tokens,output_tokens,cost_usd,success",
                    "user_id": f"eq.{user['user_id']}",
                    "success": "eq.true",
                    "limit": "100000",
                },
            )

            grouped: dict[tuple[str, str], dict] = {}
            for row in rows:
                provider = str(row.get("provider_key") or "unknown")
                model = str(row.get("model") or "unknown")
                key = (provider, model)
                item = grouped.setdefault(
                    key,
                    {
                        "provider": provider,
                        "model": model,
                        "requests": 0,
                        "total_cost_usd": 0.0,
                        "total_input_tokens": 0,
                        "total_output_tokens": 0,
                    },
                )
                item["requests"] += 1
                item["total_cost_usd"] += _coerce_float(row.get("cost_usd"))
                item["total_input_tokens"] += _coerce_int(row.get("input_tokens"))
                item["total_output_tokens"] += _coerce_int(row.get("output_tokens"))

            models = sorted(grouped.values(), key=lambda item: item["total_cost_usd"], reverse=True)
            return {"models": models}
        except SupabaseReadError as e:
            logger.warning("Supabase get_model_usage failed, falling back to SQLite: %s", e)

    db = get_db()
    models = await db.get_model_usage_breakdown(user_id=user["user_id"])
    return {"models": models}
