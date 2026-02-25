"""Chat completion router — streaming AI responses with SQLite-first logging and LangSmith-style tracing."""

import json
import logging
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sse_starlette.sse import EventSourceResponse
from models.chat import ChatCompletionRequest, ChatCompletionResponse
from services.ai_service import stream_completion, normalize_provider
from services.cost_tracker import calculate_cost
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.tracing_service import get_tracing_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("/completions")
async def chat_completion(req: ChatCompletionRequest, user: dict = Depends(get_current_user)):
    """
    Stream a chat completion response.
    Automatically saves conversation and messages to SQLite.
    Tracks tokens, cost, and latency.
    """

    async def event_generator():
        db = get_db()
        tracer = get_tracing_service()
        conversation_id = req.conversation_id

        # Create conversation if needed
        if not conversation_id:
            conversation_id = str(uuid.uuid4())
            # Use first user message as title
            title = "New Conversation"
            for msg in req.messages:
                if msg.role == "user":
                    title = msg.content[:100].strip()
                    if len(msg.content) > 100:
                        title += "..."
                    break

            try:
                await db.create_conversation({
                    "id": conversation_id,
                    "title": title,
                    "provider_key": req.provider_key,
                    "model": req.model,
                    "user_id": user["user_id"],
                })
            except Exception as e:
                logger.warning(f"Failed to create conversation: {e}")

        # ── Start Trace (LangSmith-style) ────────────────────────────
        trace_input = {
            "messages": [
                {"role": m.role, "content": m.content[:200]}
                for m in req.messages[-3:]  # last 3 messages for context
            ],
            "model": req.model,
            "provider": req.provider_key,
            "temperature": req.temperature,
            "max_tokens": req.max_tokens,
        }

        try:
            trace_ctx = await tracer.start_trace(
                name="chat_completion",
                run_type="chain",
                user_id=user["user_id"],
                conversation_id=conversation_id,
                provider_key=req.provider_key,
                model=req.model,
                input_data=trace_input,
                tags=["chat", req.provider_key or "unknown"],
                metadata={
                    "system_prompt_length": len(req.system_prompt or ""),
                    "message_count": len(req.messages),
                    "temperature": req.temperature,
                    "max_tokens": req.max_tokens,
                    "response_length": req.response_length,
                    "language": req.language,
                },
            )
        except Exception as e:
            logger.warning(f"Failed to start trace: {e}")
            trace_ctx = None

        # Save user message
        user_msg = req.messages[-1] if req.messages else None
        if user_msg and user_msg.role == "user":
            try:
                await db.create_message({
                    "id": str(uuid.uuid4()),
                    "conversation_id": conversation_id,
                    "role": "user",
                    "content": user_msg.content,
                    "attached_files": [f.model_dump() for f in user_msg.attached_files]
                    if user_msg.attached_files
                    else [],
                    "provider_key": req.provider_key,
                    "model_used": req.model,
                    "user_id": user["user_id"],
                })
            except Exception as e:
                logger.warning(f"Failed to save user message: {e}")

        # Send conversation_id first
        yield {
            "event": "metadata",
            "data": json.dumps(
                {"conversation_id": conversation_id, "type": "conversation_id"}
            ),
        }

        # ── LLM Span ────────────────────────────────────────────────
        llm_span_id = None
        if trace_ctx:
            try:
                llm_span_id = await tracer.start_span(
                    trace_ctx,
                    name=f"llm.{req.provider_key or 'unknown'}.{req.model or 'unknown'}",
                    span_type="llm",
                    input_data={
                        "model": req.model,
                        "provider": req.provider_key,
                        "message_count": len(req.messages),
                    },
                )
            except Exception as e:
                logger.warning(f"Failed to start LLM span: {e}")

        # Resolve mode system prompt (overrides req.system_prompt if mode has one)
        effective_system_prompt = req.system_prompt or ""
        if req.mode_id:
            try:
                mode = await db.get_mode(req.mode_id, user["user_id"])
                if mode and mode.get("system_prompt_id"):
                    sp = await db.get_system_prompt(mode["system_prompt_id"], user_id=user["user_id"])
                    if sp and sp.get("prompt"):
                        effective_system_prompt = sp["prompt"]
            except Exception as e:
                logger.warning(f"Failed to resolve mode system prompt: {e}")

        # Prepare messages for AI
        messages_for_ai = [
            {
                "role": msg.role,
                "content": msg.content,
                "attached_files": [f.model_dump() for f in msg.attached_files],
            }
            for msg in req.messages
        ]

        # Stream completion
        full_content = ""
        metadata = {}

        async for chunk in stream_completion(
            provider=req.provider_key,
            model=req.model,
            messages=messages_for_ai,
            system_prompt=effective_system_prompt or "You are a helpful AI assistant.",
            api_key=req.api_key,
            base_url=req.base_url,
            temperature=req.temperature,
            max_tokens=req.max_tokens,
            response_length=req.response_length,
            language=req.language,
        ):
            if chunk["type"] == "content":
                full_content += chunk["content"]
                yield {
                    "event": "content",
                    "data": json.dumps({"content": chunk["content"]}),
                }

            elif chunk["type"] == "error":
                yield {
                    "event": "error",
                    "data": json.dumps({"error": chunk["error"]}),
                }

                # End LLM span with error
                if trace_ctx and llm_span_id:
                    try:
                        await tracer.end_span(
                            trace_ctx, llm_span_id,
                            status="error", error=chunk["error"],
                        )
                    except Exception:
                        pass

                # End trace with error
                if trace_ctx:
                    try:
                        await tracer.end_trace(
                            trace_ctx, status="error", error=chunk["error"],
                        )
                    except Exception:
                        pass

                # Log error cost
                try:
                    await db.create_cost_log({
                        "request_type": "ai_completion",
                        "model": req.model,
                        "session_mode": req.provider_key,
                        "provider_key": req.provider_key,
                        "conversation_id": conversation_id,
                        "cost_usd": 0,
                        "latency_ms": 0,
                        "success": False,
                        "error_message": chunk["error"],
                        "user_id": user["user_id"],
                        "metadata": {"trace_id": trace_ctx.trace_id} if trace_ctx else {},
                    })
                except Exception as e:
                    logger.warning(f"Failed to log error cost: {e}")
                return

            elif chunk["type"] == "metadata":
                metadata = chunk["metadata"]

        # Calculate cost
        input_tokens = metadata.get("input_tokens", 0)
        output_tokens = metadata.get("output_tokens", 0)
        cost_usd = calculate_cost(
            normalize_provider(req.provider_key), req.model, input_tokens, output_tokens
        )
        latency_ms = metadata.get("latency_ms", 0)
        total_tokens = input_tokens + output_tokens

        # ── End LLM Span ─────────────────────────────────────────────
        if trace_ctx and llm_span_id:
            try:
                await tracer.end_span(
                    trace_ctx, llm_span_id,
                    status="success",
                    output={"content_length": len(full_content), "finish_reason": metadata.get("finish_reason")},
                    input_tokens=input_tokens,
                    output_tokens=output_tokens,
                    cost_usd=float(cost_usd),
                )
            except Exception as e:
                logger.warning(f"Failed to end LLM span: {e}")

        # Save assistant message
        assistant_msg_id = str(uuid.uuid4())
        try:
            await db.create_message({
                "id": assistant_msg_id,
                "conversation_id": conversation_id,
                "role": "assistant",
                "content": full_content,
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "cost_usd": float(cost_usd),
                "model_used": req.model,
                "provider_key": req.provider_key,
                "latency_ms": latency_ms,
                "finish_reason": metadata.get("finish_reason"),
                "user_id": user["user_id"],
            })
        except Exception as e:
            logger.warning(f"Failed to save assistant message: {e}")

        # Log cost (link trace_id in metadata)
        try:
            await db.create_cost_log({
                "request_type": "ai_completion",
                "model": req.model,
                "session_mode": req.provider_key,
                "provider_key": req.provider_key,
                "conversation_id": conversation_id,
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "cost_usd": float(cost_usd),
                "latency_ms": latency_ms,
                "success": True,
                "user_id": user["user_id"],
                "metadata": {"trace_id": trace_ctx.trace_id} if trace_ctx else {},
            })
        except Exception as e:
            logger.warning(f"Failed to log cost: {e}")

        # ── End Trace ────────────────────────────────────────────────
        if trace_ctx:
            try:
                await tracer.end_trace(
                    trace_ctx,
                    status="success",
                    output={
                        "content_length": len(full_content),
                        "finish_reason": metadata.get("finish_reason"),
                        "message_id": assistant_msg_id,
                    },
                    total_tokens=total_tokens,
                    total_cost_usd=float(cost_usd),
                )
            except Exception as e:
                logger.warning(f"Failed to end trace: {e}")

        # Send final metadata (include trace_id for frontend)
        yield {
            "event": "done",
            "data": json.dumps(
                {
                    "conversation_id": conversation_id,
                    "message_id": assistant_msg_id,
                    "trace_id": trace_ctx.trace_id if trace_ctx else None,
                    "input_tokens": input_tokens,
                    "output_tokens": output_tokens,
                    "total_tokens": total_tokens,
                    "cost_usd": cost_usd,
                    "latency_ms": latency_ms,
                    "finish_reason": metadata.get("finish_reason"),
                    "model": req.model,
                    "provider": req.provider_key,
                }
            ),
        }

    return EventSourceResponse(event_generator())
