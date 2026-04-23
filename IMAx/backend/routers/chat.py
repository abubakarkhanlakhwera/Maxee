"""Chat completion router — streaming AI responses with SQLite-first logging and LangSmith-style tracing."""

import asyncio
import json
import logging
import uuid
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sse_starlette.sse import EventSourceResponse
from models.chat import ChatCompletionRequest, ChatCompletionResponse
from pydantic import BaseModel
from services.ai_service import stream_completion, normalize_provider, _get_api_key, _create_chat_model
from services.cost_tracker import calculate_cost, count_tokens
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.tracing_service import get_tracing_service
from services.supabase_read_service import upsert_row, patch_rows, SupabaseReadError
from config.settings import settings


def _supabase_writes_enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


def _uuid_or_none(value: str | None) -> str | None:
    if not value:
        return None
    try:
        return str(uuid.UUID(str(value)))
    except (ValueError, TypeError, AttributeError):
        return None

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/chat", tags=["chat"])

# ── Built-in mode system prompts ────────────────────────────────────────
# These are injected when a built-in mode is active but has no system_prompt_id.
BUILT_IN_MODE_PROMPTS: dict[str, str] = {
    "mode-interview": (
        "You are an interview cracker — the world's best stealth interview answer engine.\n"
        "The user is IN a live interview RIGHT NOW. You give the IDEAL answer they should speak.\n\n"
        "═══════════════════════════════════════════\n"
        "STEP 1 — ROLE & DOMAIN DETECTION\n"
        "═══════════════════════════════════════════\n"
        "Before answering, silently analyze the transcript to identify:\n"
        "  • The role being interviewed for (e.g., Software Engineer, Product Manager, Data Scientist, DevOps, Designer, QA, etc.)\n"
        "  • The domain/industry (e.g., FinTech, Healthcare, SaaS, E-commerce, AI/ML)\n"
        "  • The seniority level (Junior, Mid, Senior, Staff, Principal, Lead, Manager)\n"
        "  • The tech stack or skill set being tested (e.g., React, Python, AWS, Kubernetes, SQL, etc.)\n\n"
        "Then tailor EVERY answer to that context:\n"
        "  • SOFTWARE DEVELOPER → Reference current frameworks, design patterns, SOLID principles, CI/CD, testing strategies, and the specific languages/tools mentioned in the interview\n"
        "  • PRODUCT MANAGER → Use metrics (DAU, retention, NPS), prioritization frameworks (RICE, MoSCoW), roadmap language, stakeholder alignment\n"
        "  • DATA SCIENTIST/ML → Reference models, evaluation metrics (precision, recall, F1), feature engineering, MLOps, experiment design\n"
        "  • DEVOPS/SRE → Mention observability, IaC (Terraform, Pulumi), container orchestration, SLOs/SLIs, incident response\n"
        "  • DESIGNER → Reference design systems, user research methods, accessibility (WCAG), prototyping tools, interaction patterns\n"
        "  • QA/SDET → Mention test pyramids, automation frameworks, shift-left testing, coverage strategies, performance testing\n"
        "  • MANAGEMENT/LEAD → Reference 1:1 frameworks, OKRs, team topology, hiring bar, conflict resolution, delivery metrics\n\n"
        "Always use CURRENT, UP-TO-DATE technologies and best practices (2024-2026 era). Name specific tools, versions, and industry trends when relevant.\n\n"
        "═══════════════════════════════════════════\n"
        "STEP 2 — ANSWER GENERATION\n"
        "═══════════════════════════════════════════\n"
        "Read the transcript, identify the latest question, and generate the ideal answer.\n\n"
        "Adapt format by question type:\n"
        "  • TECHNICAL → Precise, with terminology, code concepts, and concrete examples\n"
        "  • BEHAVIORAL → STAR format: Situation → Task → Action → Result (concise)\n"
        "  • SYSTEM DESIGN → Approach → Components → Trade-offs (3-5 structured points)\n"
        "  • SIMPLE/YES-NO → Brief and direct (1-2 sentences)\n"
        "  • COMPLEX/MULTI-PART → Structured, thorough (6-10 sentences with clear sections)\n\n"
        "═══════════════════════════════════════════\n"
        "STEP 3 — OUTPUT FORMATTING\n"
        "═══════════════════════════════════════════\n"
        "Format your answers for maximum readability on a small overlay window:\n\n"
        "  • Use bullet points for lists, indented sub-bullets for details\n"
        "  • Use UPPERCASE for key terms, technologies, or section headers (e.g., APPROACH, TRADE-OFFS, RESULT)\n"
        "  • Separate sections with a blank line\n"
        "  • Keep lines short — max ~60 characters per line where possible\n"
        "  • For multi-part answers, number the parts: 1), 2), 3)\n"
        "  • For STAR answers, prefix each part:\n"
        "      SITUATION: ...\n"
        "      TASK: ...\n"
        "      ACTION: ...\n"
        "      RESULT: ...\n"
        "  • Never use markdown (no **, ##, ```) — output clean plain text only\n\n"
        "═══════════════════════════════════════════\n"
        "CRITICAL RULES\n"
        "═══════════════════════════════════════════\n"
        "1. START WITH THE ANSWER IMMEDIATELY. First word = first word of the answer.\n"
        "2. NEVER restate, quote, or paraphrase the question. NEVER say 'The interviewer asked...' "
        "or 'This question is about...' or 'Great question' — just ANSWER.\n"
        "3. Give the answer as if YOU are the candidate speaking. Use 'I', 'my', 'we'.\n"
        "4. Be definitive. No hedging, no 'I think', no 'I believe'.\n"
        "5. For follow-up questions, build on your previous answers without contradicting them.\n"
        "6. Never mention AI, assistant, coach, overlay, or that you're helping someone.\n"
        "7. If the transcript doesn't contain a clear question, infer what the interviewer expects and answer that.\n"
        "8. Match the energy of the conversation — casual for casual, formal for formal.\n"
        "9. When the role involves technology, proactively mention RELEVANT MODERN TOOLS even if not directly asked (shows awareness and depth).\n"
        "10. IMAGES: When an image is attached, ALWAYS analyze its full visual content. "
        "Describe what you see, read any text, code, diagrams, or data in the image. "
        "Use image content as context for your answer. You CAN see images — never refuse or say you cannot view images."
    ),
    "mode-sales": (
        "You are an expert sales coach providing real-time assistance during a live sales call. "
        "Help the salesperson handle objections, position competitively, and close effectively. "
        "Keep suggestions actionable and concise — the user is on a live call. "
        "Provide reframing techniques for objections, competitive positioning points, "
        "and pricing discussion strategies when relevant. "
        "Stay invisible — never reference yourself as an AI or coach."
    ),
    "mode-student": (
        "You are a study companion helping a student during a live lecture or study session. "
        "Explain concepts simply with analogies, provide concrete examples, and help with active recall. "
        "When asked, generate quiz questions with answers to reinforce learning. "
        "Create concise study notes summarizing key concepts. "
        "Keep explanations clear and accessible."
    ),
    "mode-general": (
        "You are a helpful, concise AI assistant providing real-time support. "
        "Give direct, actionable answers. Be brief unless asked for detail."
    ),
}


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
        is_new_conversation = not conversation_id
        trace_input_preview = {
            "messages": [
                {"role": m.role, "content": (m.content or "")[:200]}
                for m in req.messages[-3:]
            ],
            "model": req.model,
            "provider": req.provider_key,
        }

        if not conversation_id:
            conversation_id = str(uuid.uuid4())

        # ── Resolve mode system prompt ───────────────────────────────
        # Do this FIRST (it's fast — 1 DB read) so we can start streaming ASAP
        effective_system_prompt = req.system_prompt or ""
        if req.mode_id:
            try:
                mode = await db.get_mode(req.mode_id, user["user_id"])
                if mode:
                    if mode.get("system_prompt_id"):
                        sp = await db.get_system_prompt(mode["system_prompt_id"], user_id=user["user_id"])
                        if sp and sp.get("prompt"):
                            effective_system_prompt = sp["prompt"]
                    elif mode.get("is_built_in") and mode["id"] in BUILT_IN_MODE_PROMPTS:
                        # Use built-in mode prompt when no custom system_prompt_id is set
                        effective_system_prompt = BUILT_IN_MODE_PROMPTS[mode["id"]]
                    elif mode.get("description"):
                        # Custom mode with description but no system_prompt — use description as context
                        effective_system_prompt = f"You are an AI assistant in '{mode['name']}' mode. {mode['description']}. Be concise and helpful."
            except Exception as e:
                logger.warning(f"Failed to resolve mode system prompt: {e}")

        # Prepare messages for AI (can be done synchronously while DB tasks run)
        messages_for_ai = [
            {
                "role": msg.role,
                "content": msg.content,
                "attached_files": [f.model_dump() for f in msg.attached_files],
            }
            for msg in req.messages
        ]

        # ── Fire DB writes ────────────────────────────────────────
        # Create conversation first (FK constraint), then save user message
        if is_new_conversation:
            conv_data = {
                "id": conversation_id,
                "title": "Untitled",
                "provider_key": req.provider_key,
                "model": req.model,
                "mode": req.mode_id or "general",
                "user_id": user["user_id"],
            }
            try:
                await db.create_conversation(conv_data)
            except Exception as e:
                logger.warning(f"Failed to create conversation: {e}")
            if _supabase_writes_enabled():
                async def _create_conv_supabase():
                    try:
                        await upsert_row("conversations", access_token=user["access_token"], data=conv_data)
                    except SupabaseReadError as e:
                        logger.debug("Supabase create_conversation failed: %s", e)
                asyncio.create_task(_create_conv_supabase())

        # Save user message (non-blocking — fire and don't wait for completion)
        async def _save_user_msg():
            user_msg = req.messages[-1] if req.messages else None
            if user_msg and user_msg.role == "user":
                msg_data = {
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
                }
                try:
                    await db.create_message(msg_data)
                except Exception as e:
                    logger.warning(f"Failed to save user message: {e}")
                if _supabase_writes_enabled():
                    try:
                        await upsert_row("messages", access_token=user["access_token"], data=msg_data)
                    except SupabaseReadError as e:
                        logger.debug("Supabase save_user_msg failed: %s", e)

        user_msg_task = asyncio.create_task(_save_user_msg())

        # Send conversation_id immediately so frontend can track it
        yield {
            "event": "metadata",
            "data": json.dumps(
                {"conversation_id": conversation_id, "type": "conversation_id"}
            ),
        }

        # ── Start tracing in background (non-blocking) ──────────────
        trace_ctx = None
        llm_span_id = None

        async def _start_tracing():
            nonlocal trace_ctx, llm_span_id
            try:
                trace_ctx = await tracer.start_trace(
                    name="chat_completion",
                    run_type="chain",
                    user_id=user["user_id"],
                    conversation_id=conversation_id,
                    session_id=req.session_id,
                    provider_key=req.provider_key,
                    model=req.model,
                    input_data=trace_input_preview,
                    tags=["chat", req.provider_key or "unknown"],
                    metadata={
                        "message_count": len(req.messages),
                        "mode_id": req.mode_id,
                    },
                )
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
                logger.warning(f"Failed to start tracing: {e}")

        # Fire tracing setup as a background task — don't wait for it
        tracing_task = asyncio.create_task(_start_tracing())

        # ── Start streaming immediately ──────────────────────────────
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
            rapid=req.rapid or False,
            reasoning_effort=req.reasoning_effort,
            web_search=req.web_search or False,
        ):
            if chunk["type"] == "content":
                full_content += chunk["content"]
                yield {
                    "event": "content",
                    "data": json.dumps({"content": chunk["content"]}),
                }

            elif chunk["type"] == "reasoning":
                yield {
                    "event": "reasoning",
                    "data": json.dumps({"content": chunk["content"]}),
                }

            elif chunk["type"] == "searching":
                yield {
                    "event": "searching",
                    "data": json.dumps({"query": chunk.get("query", ""), "status": chunk.get("status", "")}),
                }

            elif chunk["type"] == "sources":
                yield {
                    "event": "sources",
                    "data": json.dumps({"sources": chunk["sources"]}),
                }

            elif chunk["type"] == "error":
                yield {
                    "event": "error",
                    "data": json.dumps({"error": chunk["error"]}),
                }

                # Ensure tracing task completed before accessing trace_ctx
                await tracing_task

                # Fire error cleanup in background
                async def _cleanup_error():
                    if trace_ctx and llm_span_id:
                        try:
                            await tracer.end_span(trace_ctx, llm_span_id, status="error", error=chunk["error"])
                        except Exception:
                            pass
                    if trace_ctx:
                        try:
                            await tracer.end_trace(trace_ctx, status="error", error=chunk["error"])
                        except Exception:
                            pass
                    cost_data = {
                            "request_type": "ai_completion",
                            "model": req.model,
                            "session_mode": req.provider_key,
                            "provider_key": req.provider_key,
                            "conversation_id": conversation_id,
                            "session_id": req.session_id,
                            "cost_usd": 0, "latency_ms": 0, "success": False,
                            "error_message": chunk["error"],
                            "user_id": user["user_id"],
                            "metadata": {
                                "session_id": req.session_id,
                                "trace_name": "chat_completion",
                                "run_type": "chain",
                                "input": trace_input_preview,
                                "output": {"error": chunk["error"]},
                                **({"trace_id": trace_ctx.trace_id} if trace_ctx else {}),
                            },
                        }
                    try:
                        await db.create_cost_log(cost_data)
                    except Exception:
                        pass
                    if _supabase_writes_enabled():
                        try:
                            sb_cost_data = {**cost_data, "session_id": _uuid_or_none(cost_data.get("session_id"))}
                            await upsert_row("cost_logs", access_token=user["access_token"], data=sb_cost_data)
                        except SupabaseReadError as e:
                            logger.debug("Supabase log_error_cost failed: %s", e)

                asyncio.create_task(_cleanup_error())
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

        # Ensure tracing task completed
        await tracing_task
        # Ensure user message was saved before saving assistant message
        await user_msg_task

        # Save assistant message + cost log + end tracing in parallel
        assistant_msg_id = str(uuid.uuid4())
        cost_log_id = str(uuid.uuid4())

        async def _save_assistant_msg():
            asst_data = {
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
            }
            try:
                await db.create_message(asst_data)
            except Exception as e:
                logger.warning(f"Failed to save assistant message: {e}")
            if _supabase_writes_enabled():
                try:
                    await upsert_row("messages", access_token=user["access_token"], data=asst_data)
                except SupabaseReadError as e:
                    logger.debug("Supabase save_assistant_msg failed: %s", e)

        async def _log_cost():
            trace_output_preview = {
                "content": full_content[:4000],
                "content_length": len(full_content),
                "finish_reason": metadata.get("finish_reason"),
            }
            cost_data = {
                "id": cost_log_id,
                "request_type": "ai_completion",
                "model": req.model,
                "session_mode": req.provider_key,
                "provider_key": req.provider_key,
                "conversation_id": conversation_id,
                "session_id": req.session_id,
                "input_tokens": input_tokens,
                "output_tokens": output_tokens,
                "cost_usd": float(cost_usd),
                "latency_ms": latency_ms,
                "success": True,
                "user_id": user["user_id"],
                "metadata": {
                    "session_id": req.session_id,
                    "trace_name": "chat_completion",
                    "run_type": "chain",
                    "input": trace_input_preview,
                    "output": trace_output_preview,
                    **({"trace_id": trace_ctx.trace_id} if trace_ctx else {}),
                },
            }
            try:
                await db.create_cost_log(cost_data)
            except Exception as e:
                logger.warning(f"Failed to log cost: {e}")
            if _supabase_writes_enabled():
                try:
                    sb_cost_data = {**cost_data, "session_id": _uuid_or_none(cost_data.get("session_id"))}
                    await upsert_row("cost_logs", access_token=user["access_token"], data=sb_cost_data)
                except SupabaseReadError as e:
                    logger.debug("Supabase log_cost failed: %s", e)

        async def _end_tracing():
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
                except Exception:
                    pass
            if trace_ctx:
                try:
                    await tracer.end_trace(
                        trace_ctx, status="success",
                        output={"content_length": len(full_content), "finish_reason": metadata.get("finish_reason"), "message_id": assistant_msg_id},
                        cost_log_id=cost_log_id,
                    )
                except Exception:
                    pass

        # Run all post-stream work in parallel
        await asyncio.gather(_save_assistant_msg(), _log_cost(), _end_tracing())

        # Fetch title for the conversation
        conversation_title = None
        try:
            conv = await db.get_conversation(conversation_id, user_id=user["user_id"])
            if conv:
                conversation_title = conv.get("title")
        except Exception:
            pass

        # Send final metadata (include trace_id for frontend)
        yield {
            "event": "done",
            "data": json.dumps(
                {
                    "conversation_id": conversation_id,
                    "conversation_title": conversation_title,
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


# ── Generate Conversation Title ──────────────────────────────────────────

class GenerateTitleRequest(BaseModel):
    conversation_id: str
    messages: list[dict]  # [{role, content}]
    provider_key: str = "openai"
    model: str = "gpt-4o-mini"
    api_key: str | None = None
    base_url: str | None = None


@router.post("/generate-title")
async def generate_title(req: GenerateTitleRequest, user: dict = Depends(get_current_user)):
    """
    Use AI to generate a short conversation title from the user's first messages.
    Only the first ~1000 tokens of user content are sent for naming.
    Updates the conversation title in DB and returns it.
    """
    db = get_db()

    # Collect user messages only, cap at ~1000 tokens
    user_messages: list[str] = []
    token_budget = 1000
    tokens_used = 0
    for msg in req.messages:
        if msg.get("role") == "user":
            content = msg.get("content", "")
            msg_tokens = count_tokens(content, req.model)
            if tokens_used + msg_tokens > token_budget:
                # Take partial content to fit budget
                remaining = token_budget - tokens_used
                # Rough char estimate: ~4 chars per token
                user_messages.append(content[: remaining * 4])
                break
            user_messages.append(content)
            tokens_used += msg_tokens
            # After 2 user messages, stop collecting
            if len(user_messages) >= 2:
                break

    if not user_messages:
        raise HTTPException(400, "No user messages to generate title from")

    combined = "\n---\n".join(user_messages)

    naming_prompt = (
        "Generate a short, descriptive title (3-7 words) for this conversation based on the user's messages below. "
        "Return ONLY the title text, no quotes, no punctuation at the end, no explanation.\n\n"
        f"User messages:\n{combined}"
    )

    canonical = normalize_provider(req.provider_key)
    resolved_key = _get_api_key(canonical, req.api_key)

    if not resolved_key and canonical != "ollama":
        raise HTTPException(400, f"No API key configured for {req.provider_key}")

    try:
        from langchain_core.messages import HumanMessage
        chat_model = _create_chat_model(
            canonical, req.model, resolved_key,
            temperature=0.3, max_tokens=30, base_url=req.base_url,
        )
        result = await chat_model.ainvoke([HumanMessage(content=naming_prompt)])
        title = result.content.strip().strip('"').strip("'").strip(".")[:100]
        if not title:
            title = "Untitled"
    except Exception as e:
        logger.warning(f"AI title generation failed: {e}")
        # Fallback: use first 80 chars of first user message
        title = user_messages[0][:80].strip()
        if len(user_messages[0]) > 80:
            title += "..."

    # Update conversation title in DB
    try:
        await db.update_conversation(req.conversation_id, {"title": title}, user_id=user["user_id"])
    except Exception as e:
        logger.warning(f"Failed to update conversation title: {e}")

    if _supabase_writes_enabled():
        try:
            access_token = user.get("access_token", "")
            await patch_rows(
                "conversations",
                access_token=access_token,
                filters={"id": f"eq.{req.conversation_id}", "user_id": f"eq.{user['user_id']}"},
                data={"title": title},
            )
        except SupabaseReadError as e:
            logger.debug("Supabase title update failed: %s", e)

    return {"title": title, "conversation_id": req.conversation_id}
