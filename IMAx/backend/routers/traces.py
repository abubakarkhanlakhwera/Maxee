"""Traces analytics router — LangSmith-style observability for AI requests.

Provides endpoints for listing traces, viewing trace details with spans,
submitting feedback, and querying analytics summaries.
"""

import logging
import json
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, Query, HTTPException
from typing import Optional
from pydantic import BaseModel, Field
from services.database_service import get_db
from services.auth_middleware import get_current_user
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
    metadata = row.get("metadata") or {}
    if isinstance(metadata, str):
        try:
            metadata = json.loads(metadata)
        except json.JSONDecodeError:
            metadata = {}
    input_tokens = _to_int(row.get("input_tokens"))
    output_tokens = _to_int(row.get("output_tokens"))
    return {
        "id": row.get("id"),
        "user_id": row.get("user_id"),
        "conversation_id": row.get("conversation_id"),
        "session_id": row.get("session_id") or metadata.get("session_id"),
        "name": metadata.get("trace_name") or "chat_completion",
        "run_type": metadata.get("run_type") or "chain",
        "status": "success" if _to_bool(row.get("success")) else "error",
        "input": metadata.get("input") or {},
        "output": metadata.get("output") or {},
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
    user: dict = Depends(get_current_user),
):
    """List traces with filters — paginated, newest first."""
    if _supabase_reads_enabled():
        try:
            params = {
                "select": "id,user_id,conversation_id,provider_key,model,input_tokens,output_tokens,cost_usd,latency_ms,success,error_message,created_at,metadata",
                "user_id": f"eq.{user['user_id']}",
                "order": "created_at.desc",
                "limit": str(limit),
                "offset": str(offset),
            }
            if conversation_id:
                params["conversation_id"] = f"eq.{conversation_id}"
            if from_date:
                params["created_at"] = f"gte.{from_date}"
            if name:
                # best-effort name filtering from metadata is not pushed down
                pass
            rows = await select_rows("cost_logs", access_token=user["access_token"], params=params)
            if to_date:
                rows = [r for r in rows if str(r.get("created_at", "")) <= to_date]
            traces = [_trace_from_cost_log(r) for r in rows]
            if status:
                traces = [t for t in traces if t.get("status") == status]
            if session_id:
                traces = [t for t in traces if t.get("session_id") == session_id]
            if name:
                traces = [t for t in traces if str(t.get("name", "")).lower() == name.lower()]
            return {"traces": traces, "count": len(traces)}
        except SupabaseReadError as e:
            logger.warning("Supabase list_traces failed, falling back to SQLite: %s", e)

    db = get_db()
    traces = await db.list_traces(
        user_id=user["user_id"],
        conversation_id=conversation_id,
        session_id=session_id,
        status=status,
        name=name,
        from_date=from_date,
        to_date=to_date,
        limit=limit,
        offset=offset,
    )
    return {"traces": traces, "count": len(traces)}


@router.get("/summary")
async def get_trace_summary(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(get_current_user),
):
    """Aggregate trace statistics for the analytics dashboard."""
    if _supabase_reads_enabled():
        try:
            from_date = _period_to_date(period)
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "input_tokens,output_tokens,cost_usd,latency_ms,success,created_at",
                    "user_id": f"eq.{user['user_id']}",
                    "created_at": f"gte.{from_date}",
                    "limit": "100000",
                },
            )
            total = len(rows)
            success_rows = [r for r in rows if _to_bool(r.get("success"))]
            error_rows = [r for r in rows if not _to_bool(r.get("success"))]
            total_latency = sum(_to_float(r.get("latency_ms")) for r in success_rows)
            total_cost = sum(_to_float(r.get("cost_usd")) for r in rows)
            total_tokens = sum(_to_int(r.get("input_tokens")) + _to_int(r.get("output_tokens")) for r in rows)
            return {
                "total_traces": total,
                "success_count": len(success_rows),
                "error_count": len(error_rows),
                "avg_latency_ms": (total_latency / len(success_rows)) if success_rows else 0,
                "total_cost_usd": round(total_cost, 6),
                "total_tokens": total_tokens,
            }
        except SupabaseReadError as e:
            logger.warning("Supabase get_trace_summary failed, falling back to SQLite: %s", e)

    db = get_db()
    from_date = _period_to_date(period)
    summary = await db.get_trace_summary(from_date, user_id=user["user_id"])
    return summary


@router.get("/latency")
async def get_latency_percentiles(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(get_current_user),
):
    """Get p50/p90/p95/p99 latency percentiles from successful traces."""
    if _supabase_reads_enabled():
        try:
            from_date = _period_to_date(period)
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "latency_ms,success,created_at",
                    "user_id": f"eq.{user['user_id']}",
                    "success": "eq.true",
                    "created_at": f"gte.{from_date}",
                    "limit": "100000",
                },
            )
            latencies = sorted(_to_float(r.get("latency_ms")) for r in rows if _to_float(r.get("latency_ms")) > 0)
            return {
                "p50": round(_percentile(latencies, 0.50), 2),
                "p90": round(_percentile(latencies, 0.90), 2),
                "p95": round(_percentile(latencies, 0.95), 2),
                "p99": round(_percentile(latencies, 0.99), 2),
            }
        except SupabaseReadError as e:
            logger.warning("Supabase get_latency_percentiles failed, falling back to SQLite: %s", e)

    db = get_db()
    from_date = _period_to_date(period)
    percentiles = await db.get_latency_percentiles(from_date, user_id=user["user_id"])
    return percentiles


@router.get("/timeline")
async def get_trace_timeline(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(get_current_user),
):
    """Hourly trace count, avg latency, cost, and error count for timeline charts."""
    db = get_db()
    from_date = _period_to_date(period)
    timeline = await db.get_trace_timeline(from_date, user_id=user["user_id"])
    return {"timeline": timeline}


@router.get("/models")
async def get_model_breakdown(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(get_current_user),
):
    """Breakdown by provider + model with success/error rates and costs."""
    if _supabase_reads_enabled():
        try:
            from_date = _period_to_date(period)
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "provider_key,model,latency_ms,cost_usd,input_tokens,output_tokens,success,created_at",
                    "user_id": f"eq.{user['user_id']}",
                    "created_at": f"gte.{from_date}",
                    "limit": "100000",
                },
            )
            grouped: dict[tuple[str, str], dict] = {}
            for row in rows:
                provider = str(row.get("provider_key") or "unknown")
                model_name = str(row.get("model") or "unknown")
                key = (provider, model_name)
                item = grouped.setdefault(key, {
                    "provider": provider,
                    "model": model_name,
                    "total_traces": 0,
                    "success_count": 0,
                    "error_count": 0,
                    "avg_latency_ms": 0.0,
                    "total_cost_usd": 0.0,
                    "total_tokens": 0,
                })
                item["total_traces"] += 1
                if _to_bool(row.get("success")):
                    item["success_count"] += 1
                else:
                    item["error_count"] += 1
                item["avg_latency_ms"] += _to_float(row.get("latency_ms"))
                item["total_cost_usd"] += _to_float(row.get("cost_usd"))
                item["total_tokens"] += _to_int(row.get("input_tokens")) + _to_int(row.get("output_tokens"))

            models = []
            for item in grouped.values():
                denom = item["total_traces"] or 1
                item["avg_latency_ms"] = round(item["avg_latency_ms"] / denom, 2)
                item["total_cost_usd"] = round(item["total_cost_usd"], 6)
                models.append(item)
            models.sort(key=lambda m: m["total_cost_usd"], reverse=True)
            return {"models": models}
        except SupabaseReadError as e:
            logger.warning("Supabase get_model_breakdown failed, falling back to SQLite: %s", e)

    db = get_db()
    from_date = _period_to_date(period)
    breakdown = await db.get_trace_model_breakdown(from_date, user_id=user["user_id"])
    return {"models": breakdown}


@router.get("/{trace_id}")
async def get_trace_detail(
    trace_id: str,
    user: dict = Depends(get_current_user),
):
    """Get a single trace with all its spans and feedback (LangSmith trace view)."""
    if _supabase_reads_enabled():
        try:
            rows = await select_rows(
                "cost_logs",
                access_token=user["access_token"],
                params={
                    "select": "id,user_id,conversation_id,provider_key,model,input_tokens,output_tokens,cost_usd,latency_ms,success,error_message,created_at,metadata",
                    "id": f"eq.{trace_id}",
                    "user_id": f"eq.{user['user_id']}",
                    "limit": "1",
                },
            )
            if not rows:
                raise HTTPException(status_code=404, detail="Trace not found")
            trace = _trace_from_cost_log(rows[0])
            span = {
                "id": trace["id"],
                "name": trace["name"],
                "span_type": "llm",
                "status": trace["status"],
                "latency_ms": trace["latency_ms"],
                "input_tokens": _to_int(rows[0].get("input_tokens")),
                "output_tokens": _to_int(rows[0].get("output_tokens")),
                "cost_usd": _to_float(rows[0].get("cost_usd")),
                "input": trace.get("input") or {},
                "output": trace.get("output") or {},
                "error": trace.get("error") or "",
            }
            trace["spans"] = [span]
            trace["feedback"] = []
            return trace
        except HTTPException:
            raise
        except SupabaseReadError as e:
            logger.warning("Supabase get_trace_detail failed, falling back to SQLite: %s", e)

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
    user: dict = Depends(get_current_user),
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
    user: dict = Depends(get_current_user),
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
