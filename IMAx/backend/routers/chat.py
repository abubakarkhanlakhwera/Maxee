"""Chat completion router — streaming AI responses with SQLite-first logging."""

import json
import logging
import uuid
from datetime import datetime
from fastapi import APIRouter, HTTPException
from sse_starlette.sse import EventSourceResponse
from models.chat import ChatCompletionRequest, ChatCompletionResponse
from services.ai_service import stream_completion
from services.cost_tracker import calculate_cost
from services.database_service import get_db

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("/completions")
async def chat_completion(req: ChatCompletionRequest):
    """
    Stream a chat completion response.
    Automatically saves conversation and messages to SQLite.
    Tracks tokens, cost, and latency.
    """

    async def event_generator():
        db = get_db()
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
                })
            except Exception as e:
                logger.warning(f"Failed to create conversation: {e}")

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
            system_prompt=req.system_prompt or "You are a helpful AI assistant.",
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
                # Log error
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
            req.provider_key, req.model, input_tokens, output_tokens
        )
        latency_ms = metadata.get("latency_ms", 0)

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
            })
        except Exception as e:
            logger.warning(f"Failed to save assistant message: {e}")

        # Log cost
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
            })
        except Exception as e:
            logger.warning(f"Failed to log cost: {e}")

        # Send final metadata
        yield {
            "event": "done",
            "data": json.dumps(
                {
                    "conversation_id": conversation_id,
                    "message_id": assistant_msg_id,
                    "input_tokens": input_tokens,
                    "output_tokens": output_tokens,
                    "total_tokens": input_tokens + output_tokens,
                    "cost_usd": cost_usd,
                    "latency_ms": latency_ms,
                    "finish_reason": metadata.get("finish_reason"),
                    "model": req.model,
                    "provider": req.provider_key,
                }
            ),
        }

    return EventSourceResponse(event_generator())
