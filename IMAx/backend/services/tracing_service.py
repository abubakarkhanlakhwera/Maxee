"""
TracingService — LangSmith-style request tracing for IMAx.

Each chat completion request creates a Trace (top-level run).
Each step within the request (model init, prompt build, LLM stream,
token counting, cost calculation) creates a Span within the trace.

Traces are linked to conversations via conversation_id (LangSmith "threads").
All data syncs to Supabase through the existing sync queue.
"""

import json
import logging
import time
import uuid
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _uuid() -> str:
    return str(uuid.uuid4())


class TraceContext:
    """
    Holds the current trace and active span IDs for a single request.
    Passed through the request lifecycle to correlate spans.
    """

    def __init__(
        self,
        trace_id: str,
        user_id: str = "",
        conversation_id: Optional[str] = None,
        session_id: Optional[str] = None,
        provider_key: Optional[str] = None,
        model: Optional[str] = None,
        tags: Optional[list[str]] = None,
    ):
        self.trace_id = trace_id
        self.user_id = user_id
        self.conversation_id = conversation_id
        self.session_id = session_id
        self.provider_key = provider_key
        self.model = model
        self.tags = tags or []
        self.start_time = _now()
        self._start_mono = time.monotonic()
        self._spans: dict[str, dict] = {}  # span_id -> span info

    def elapsed_ms(self) -> int:
        return int((time.monotonic() - self._start_mono) * 1000)


class TracingService:
    """
    High-level API for creating and managing traces and spans.
    Works with DatabaseService for persistence.
    """

    async def start_trace(
        self,
        name: str = "chat_completion",
        run_type: str = "chain",
        user_id: str = "",
        conversation_id: Optional[str] = None,
        session_id: Optional[str] = None,
        provider_key: Optional[str] = None,
        model: Optional[str] = None,
        input_data: Optional[dict] = None,
        tags: Optional[list[str]] = None,
        metadata: Optional[dict] = None,
    ) -> TraceContext:
        """Start a new trace and persist it. Returns a TraceContext for tracking."""
        from services.database_service import get_db

        trace_id = _uuid()
        db = get_db()

        await db.create_trace({
            "id": trace_id,
            "user_id": user_id,
            "conversation_id": conversation_id,
            "session_id": session_id,
            "name": name,
            "run_type": run_type,
            "status": "pending",
            "input": input_data or {},
            "provider_key": provider_key,
            "model": model,
            "tags": tags or [],
            "metadata": metadata or {},
            "start_time": _now(),
        })

        ctx = TraceContext(
            trace_id=trace_id,
            user_id=user_id,
            conversation_id=conversation_id,
            session_id=session_id,
            provider_key=provider_key,
            model=model,
            tags=tags,
        )

        logger.debug(f"Trace started: {trace_id} ({name})")
        return ctx

    async def end_trace(
        self,
        ctx: TraceContext,
        status: str = "success",
        output: Optional[dict] = None,
        error: Optional[str] = None,
        total_tokens: int = 0,
        total_cost_usd: float = 0.0,
    ):
        """Complete a trace with final results."""
        from services.database_service import get_db

        db = get_db()
        latency_ms = ctx.elapsed_ms()

        await db.update_trace(ctx.trace_id, {
            "status": status,
            "output": output or {},
            "error": error,
            "total_tokens": total_tokens,
            "total_cost_usd": total_cost_usd,
            "latency_ms": latency_ms,
            "end_time": _now(),
        })

        logger.debug(
            f"Trace ended: {ctx.trace_id} status={status} "
            f"tokens={total_tokens} cost=${total_cost_usd:.6f} latency={latency_ms}ms"
        )

    async def start_span(
        self,
        ctx: TraceContext,
        name: str,
        span_type: str = "llm",
        parent_span_id: Optional[str] = None,
        input_data: Optional[dict] = None,
        metadata: Optional[dict] = None,
    ) -> str:
        """Start a new span within a trace. Returns a span_id."""
        from services.database_service import get_db

        span_id = _uuid()
        db = get_db()
        now = _now()

        await db.create_span({
            "id": span_id,
            "trace_id": ctx.trace_id,
            "parent_span_id": parent_span_id,
            "user_id": ctx.user_id,
            "name": name,
            "span_type": span_type,
            "status": "pending",
            "input": input_data or {},
            "provider_key": ctx.provider_key,
            "model": ctx.model,
            "metadata": metadata or {},
            "start_time": now,
        })

        ctx._spans[span_id] = {"start_mono": time.monotonic(), "name": name}
        return span_id

    async def end_span(
        self,
        ctx: TraceContext,
        span_id: str,
        status: str = "success",
        output: Optional[dict] = None,
        error: Optional[str] = None,
        input_tokens: int = 0,
        output_tokens: int = 0,
        cost_usd: float = 0.0,
    ):
        """Complete a span with results."""
        from services.database_service import get_db

        db = get_db()
        span_info = ctx._spans.get(span_id, {})
        start_mono = span_info.get("start_mono", time.monotonic())
        latency_ms = int((time.monotonic() - start_mono) * 1000)

        await db.update_span(span_id, {
            "status": status,
            "output": output or {},
            "error": error,
            "input_tokens": input_tokens,
            "output_tokens": output_tokens,
            "cost_usd": cost_usd,
            "latency_ms": latency_ms,
            "end_time": _now(),
        })

    async def add_feedback(
        self,
        trace_id: str,
        user_id: str = "",
        score: Optional[float] = None,
        value: Optional[str] = None,
        comment: Optional[str] = None,
        correction: Optional[str] = None,
        message_id: Optional[str] = None,
        conversation_id: Optional[str] = None,
        feedback_source: str = "user",
    ) -> dict:
        """Add feedback (thumbs up/down, rating) to a trace."""
        from services.database_service import get_db

        db = get_db()
        return await db.create_feedback({
            "user_id": user_id,
            "trace_id": trace_id,
            "message_id": message_id,
            "conversation_id": conversation_id,
            "score": score,
            "value": value,
            "comment": comment,
            "correction": correction,
            "feedback_source": feedback_source,
        })


# ── Singleton ───────────────────────────────────────────────────────────

_tracing_service: Optional[TracingService] = None


def get_tracing_service() -> TracingService:
    """Get or create the global TracingService instance."""
    global _tracing_service
    if _tracing_service is None:
        _tracing_service = TracingService()
    return _tracing_service
