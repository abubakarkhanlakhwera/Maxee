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
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/traces", tags=["traces"])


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
