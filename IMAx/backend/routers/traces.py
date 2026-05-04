"""Traces analytics router — LangSmith-style observability for AI requests.

Provides endpoints for listing traces, viewing trace details with spans,
submitting feedback, and querying analytics summaries.
"""

import logging
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query, HTTPException
from typing import Optional
from pydantic import BaseModel, Field
from services.database_service import get_db
from services.entitlement_service import require_analytics_entitlement
from services.supabase_read_service import select_rows, SupabaseReadError
from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/traces", tags=["traces"])


def _supabase_reads_enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


def _to_bool(value) -> bool:
    if isinstance(value, bool):
        return value
    if isinstance(value, int):
        return value != 0
    if isinstance(value, str):
        return value.lower() in {"true", "1", "t", "yes"}
    return False


def _to_int(value) -> int:
    try:
        return int(value or 0)
    except (TypeError, ValueError):
        return 0


def _to_float(value) -> float:
    try:
        return float(value or 0.0)
    except (TypeError, ValueError):
        return 0.0


def _trace_from_cost_log(row: dict) -> dict:
    input_tokens = _to_int(row.get("input_tokens"))
    output_tokens = _to_int(row.get("output_tokens"))
    return {
        "id": row.get("id"),
        "user_id": row.get("user_id"),
        "conversation_id": row.get("conversation_id"),
        "session_id": row.get("session_id"),
        "name": row.get("name") or row.get("request_type") or "chat_completion",
        "run_type": row.get("run_type") or "chain",
        "status": "success" if _to_bool(row.get("success")) else "error",
        "input": row.get("input") or {},
        "output": row.get("output") or {},
        "error": row.get("error_message") or "",
        "provider_key": row.get("provider_key"),
        "model": row.get("model"),
        "latency_ms": _to_float(row.get("latency_ms")),
        "total_tokens": input_tokens + output_tokens,
        "total_cost_usd": _to_float(row.get("cost_usd")),
        "start_time": row.get("created_at"),
        "created_at": row.get("created_at"),
        "updated_at": row.get("created_at"),
        "feedback_score": None,
    }


def _parse_row_datetime(row: dict) -> datetime | None:
    raw = str(row.get("created_at") or "")
    if not raw:
        return None
    try:
        return datetime.fromisoformat(raw.replace("Z", "+00:00"))
    except ValueError:
        return None


def _summary_from_cost_logs(rows: list[dict]) -> dict:
    total_traces = len(rows)
    success_count = sum(1 for row in rows if _to_bool(row.get("success")))
    error_count = total_traces - success_count
    total_tokens = sum(
        _to_int(row.get("input_tokens")) + _to_int(row.get("output_tokens"))
        for row in rows
    )
    total_cost = sum(_to_float(row.get("cost_usd")) for row in rows)
    avg_latency = (
        sum(_to_float(row.get("latency_ms")) for row in rows) / total_traces
        if total_traces
        else 0.0
    )
    latencies = [_to_float(row.get("latency_ms")) for row in rows]
    return {
        "total_traces": total_traces,
        "success_count": success_count,
        "error_count": error_count,
        "total_tokens": total_tokens,
        "total_cost_usd": round(total_cost, 6),
        "avg_latency_ms": round(avg_latency, 1),
        "min_latency_ms": min(latencies) if latencies else 0,
        "max_latency_ms": max(latencies) if latencies else 0,
        "avg_feedback_score": 0.0,
    }


async def _read_cloud_cost_logs(
    user: dict,
    *,
    from_date: str | None = None,
    to_date: str | None = None,
    conversation_id: str | None = None,
    session_id: str | None = None,
    status: str | None = None,
    name: str | None = None,
    limit: int = 100000,
    offset: int = 0,
    order: str = "created_at.desc",
) -> list[dict]:
    params: dict[str, str] = {
        "select": "*",
        "user_id": f"eq.{user['user_id']}",
        "order": order,
        "limit": str(limit),
        "offset": str(offset),
    }
    if conversation_id:
        params["conversation_id"] = f"eq.{conversation_id}"
    if session_id:
        params["session_id"] = f"eq.{session_id}"
    if status == "success":
        params["success"] = "eq.true"
    elif status == "error":
        params["success"] = "eq.false"
    if name:
        params["request_type"] = f"eq.{name}"
    if from_date:
        params["created_at"] = f"gte.{from_date}"

    rows = await select_rows("cost_logs", access_token=user["access_token"], params=params)
    if to_date:
        rows = [row for row in rows if str(row.get("created_at", "")) <= to_date]
    return rows


def _percentile(sorted_values: list[float], p: float) -> float:
    if not sorted_values:
        return 0.0
    k = (len(sorted_values) - 1) * p
    f = int(k)
    c = min(f + 1, len(sorted_values) - 1)
    if f == c:
        return sorted_values[f]
    d0 = sorted_values[f] * (c - k)
    d1 = sorted_values[c] * (k - f)
    return d0 + d1


# ── Request/Response Models ──────────────────────────────────────────────


class FeedbackRequest(BaseModel):
    score: Optional[float] = Field(None, description="Numeric score (e.g. 1 for thumbs up, -1 for thumbs down)")
    value: Optional[str] = Field(None, description="Categorical value (e.g. 'good', 'bad')")
    comment: Optional[str] = Field(None, description="Free-text feedback comment")
    correction: Optional[str] = Field(None, description="Corrected output text")
    feedback_source: str = Field("user", description="Source: 'user', 'auto', 'annotation'")


# ── Trace Listing & Detail ──────────────────────────────────────────────


@router.get("")
async def list_traces(
    conversation_id: Optional[str] = None,
    session_id: Optional[str] = None,
    status: Optional[str] = None,
    name: Optional[str] = None,
    from_date: Optional[str] = None,
    to_date: Optional[str] = None,
    limit: int = Query(50, le=500),
    offset: int = 0,
    user: dict = Depends(require_analytics_entitlement),
):
    """List traces with filters — paginated, newest first."""
    if _supabase_reads_enabled():
        try:
            rows = await _read_cloud_cost_logs(
                user,
                conversation_id=conversation_id,
                session_id=session_id,
                status=status,
                from_date=from_date,
                to_date=to_date,
                name=name,
                limit=limit,
                offset=offset,
            )
            return {"traces": [_trace_from_cost_log(row) for row in rows], "count": len(rows)}
        except SupabaseReadError as exc:
            logger.warning("Supabase list_traces failed, falling back to SQLite: %s", exc)

    db = get_db()
    traces = await db.list_traces(
        user_id=user["user_id"],
        conversation_id=conversation_id,
        session_id=session_id,
        status=status,
        from_date=from_date,
        to_date=to_date,
        name=name,
        limit=limit,
        offset=offset,
    )
    return {"traces": traces, "count": len(traces)}


@router.get("/summary")
async def get_trace_summary(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Aggregate trace statistics for the analytics dashboard."""
    if _supabase_reads_enabled():
        try:
            rows = await _read_cloud_cost_logs(
                user,
                from_date=_period_to_date(period),
                limit=100000,
                order="created_at.asc",
            )
            return _summary_from_cost_logs(rows)
        except SupabaseReadError as exc:
            logger.warning("Supabase trace summary failed, falling back to SQLite: %s", exc)

    db = get_db()
    return await db.get_trace_summary(_period_to_date(period), user_id=user["user_id"])


@router.get("/latency")
async def get_latency_percentiles(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Get p50/p90/p95/p99 latency percentiles from successful traces."""
    if _supabase_reads_enabled():
        try:
            rows = await _read_cloud_cost_logs(
                user,
                from_date=_period_to_date(period),
                status="success",
                limit=100000,
                order="latency_ms.asc",
            )
            latencies = sorted(
                _to_float(row.get("latency_ms"))
                for row in rows
                if _to_float(row.get("latency_ms")) > 0
            )
            return {
                "p50": round(_percentile(latencies, 0.50), 1),
                "p90": round(_percentile(latencies, 0.90), 1),
                "p95": round(_percentile(latencies, 0.95), 1),
                "p99": round(_percentile(latencies, 0.99), 1),
                "count": len(latencies),
            }
        except SupabaseReadError as exc:
            logger.warning("Supabase trace latency failed, falling back to SQLite: %s", exc)

    db = get_db()
    return await db.get_latency_percentiles(_period_to_date(period), user_id=user["user_id"])


@router.get("/timeline")
async def get_trace_timeline(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Hourly trace count, avg latency, cost, and error count for timeline charts."""
    if _supabase_reads_enabled():
        try:
            rows = await _read_cloud_cost_logs(
                user,
                from_date=_period_to_date(period),
                limit=100000,
                order="created_at.asc",
            )
            buckets: dict[str, dict] = {}
            for row in rows:
                ts = _parse_row_datetime(row)
                if not ts:
                    continue
                hour = ts.replace(minute=0, second=0, microsecond=0).isoformat()
                bucket = buckets.setdefault(
                    hour,
                    {
                        "hour": hour,
                        "trace_count": 0,
                        "avg_latency_ms": 0.0,
                        "total_cost_usd": 0.0,
                        "error_count": 0,
                        "_latency_total": 0.0,
                    },
                )
                bucket["trace_count"] += 1
                bucket["_latency_total"] += _to_float(row.get("latency_ms"))
                bucket["total_cost_usd"] += _to_float(row.get("cost_usd"))
                if not _to_bool(row.get("success")):
                    bucket["error_count"] += 1

            timeline = []
            for key in sorted(buckets.keys()):
                bucket = buckets[key]
                count = max(bucket["trace_count"], 1)
                bucket["avg_latency_ms"] = round(bucket["_latency_total"] / count, 1)
                bucket["total_cost_usd"] = round(bucket["total_cost_usd"], 6)
                bucket.pop("_latency_total", None)
                timeline.append(bucket)
            return {"timeline": timeline}
        except SupabaseReadError as exc:
            logger.warning("Supabase trace timeline failed, falling back to SQLite: %s", exc)

    db = get_db()
    timeline = await db.get_trace_timeline(_period_to_date(period), user_id=user["user_id"])
    return {"timeline": timeline}


@router.get("/models")
async def get_model_breakdown(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Breakdown by provider + model with success/error rates and costs."""
    if _supabase_reads_enabled():
        try:
            rows = await _read_cloud_cost_logs(
                user,
                from_date=_period_to_date(period),
                limit=100000,
                order="created_at.asc",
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
                        "total_traces": 0,
                        "success_count": 0,
                        "error_count": 0,
                        "total_tokens": 0,
                        "total_cost_usd": 0.0,
                        "avg_latency_ms": 0.0,
                        "_latency_total": 0.0,
                    },
                )
                item["total_traces"] += 1
                item["total_tokens"] += _to_int(row.get("input_tokens")) + _to_int(row.get("output_tokens"))
                item["total_cost_usd"] += _to_float(row.get("cost_usd"))
                item["_latency_total"] += _to_float(row.get("latency_ms"))
                if _to_bool(row.get("success")):
                    item["success_count"] += 1
                else:
                    item["error_count"] += 1

            models = []
            for item in grouped.values():
                count = max(item["total_traces"], 1)
                item["avg_latency_ms"] = round(item["_latency_total"] / count, 1)
                item["total_cost_usd"] = round(item["total_cost_usd"], 6)
                item.pop("_latency_total", None)
                models.append(item)
            models.sort(key=lambda item: item["total_traces"], reverse=True)
            return {"models": models}
        except SupabaseReadError as exc:
            logger.warning("Supabase trace models failed, falling back to SQLite: %s", exc)

    db = get_db()
    models = await db.get_trace_model_breakdown(_period_to_date(period), user_id=user["user_id"])
    return {"models": models}


@router.get("/{trace_id}")
async def get_trace_detail(
    trace_id: str,
    user: dict = Depends(require_analytics_entitlement),
):
    """Get a single trace with all its spans and feedback (LangSmith trace view)."""
    if _supabase_reads_enabled():
        try:
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "user_id": f"eq.{user['user_id']}",
                    "id": f"eq.{trace_id}",
                    "limit": "1",
                },
            )
            if rows:
                trace = _trace_from_cost_log(rows[0])
                trace["spans"] = []
                trace["feedback"] = []
                return trace
        except SupabaseReadError as exc:
            logger.warning("Supabase trace detail failed, falling back to SQLite: %s", exc)

    db = get_db()
    trace = await db.get_trace_with_spans(trace_id, user_id=user["user_id"])
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")
    return trace


# ── Feedback ─────────────────────────────────────────────────────────────


@router.post("/{trace_id}/feedback")
async def submit_feedback(
    trace_id: str,
    body: FeedbackRequest,
    user: dict = Depends(require_analytics_entitlement),
):
    """Submit feedback (thumbs up/down, rating, comment) for a trace."""
    db = get_db()

    # Verify trace exists and is owned by user
    trace = await db.get_trace(trace_id, user_id=user["user_id"])
    if not trace:
        raise HTTPException(status_code=404, detail="Trace not found")

    feedback = await db.create_feedback({
        "user_id": user["user_id"],
        "trace_id": trace_id,
        "conversation_id": trace.get("conversation_id"),
        "score": body.score,
        "value": body.value,
        "comment": body.comment,
        "correction": body.correction,
        "feedback_source": body.feedback_source,
    })
    return feedback


@router.get("/{trace_id}/feedback")
async def list_trace_feedback(
    trace_id: str,
    user: dict = Depends(require_analytics_entitlement),
):
    """List all feedback for a specific trace."""
    db = get_db()
    feedback = await db.list_feedback(
        user_id=user["user_id"],
        trace_id=trace_id,
    )
    return {"feedback": feedback, "count": len(feedback)}


# ── Helpers ──────────────────────────────────────────────────────────────


def _period_to_date(period: str) -> str:
    """Convert period shorthand to ISO date string."""
    now = datetime.now(timezone.utc)
    mapping = {
        "1d": timedelta(days=1),
        "7d": timedelta(days=7),
        "30d": timedelta(days=30),
        "90d": timedelta(days=90),
    }
    if period == "all":
        return "2000-01-01T00:00:00Z"
    delta = mapping.get(period, timedelta(days=7))
    return (now - delta).isoformat()
