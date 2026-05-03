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

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/traces", tags=["traces"])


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
        "name": row.get("name") or "chat_completion",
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
    db = get_db()
    return await db.get_trace_summary(_period_to_date(period), user_id=user["user_id"])


@router.get("/latency")
async def get_latency_percentiles(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Get p50/p90/p95/p99 latency percentiles from successful traces."""
    db = get_db()
    return await db.get_latency_percentiles(_period_to_date(period), user_id=user["user_id"])


@router.get("/timeline")
async def get_trace_timeline(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Hourly trace count, avg latency, cost, and error count for timeline charts."""
    db = get_db()
    timeline = await db.get_trace_timeline(_period_to_date(period), user_id=user["user_id"])
    return {"timeline": timeline}


@router.get("/models")
async def get_model_breakdown(
    period: str = Query("7d", description="Time period: 1d, 7d, 30d, 90d, all"),
    user: dict = Depends(require_analytics_entitlement),
):
    """Breakdown by provider + model with success/error rates and costs."""
    db = get_db()
    models = await db.get_trace_model_breakdown(_period_to_date(period), user_id=user["user_id"])
    return {"models": models}


@router.get("/{trace_id}")
async def get_trace_detail(
    trace_id: str,
    user: dict = Depends(require_analytics_entitlement),
):
    """Get a single trace with all its spans and feedback (LangSmith trace view)."""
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
