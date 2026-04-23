"""Modes CRUD router — manage built-in and custom AI modes."""

import logging
import time
import uuid
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from typing import Optional
from models.modes import ModeCreate, ModeUpdate, ModeResponse
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.tracing_service import get_tracing_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/modes", tags=["modes"])

# Track which users have been seeded (avoids DB query on every list call)
_seeded_users: set[str] = set()


@router.get("", response_model=list[ModeResponse])
async def list_modes(user: dict = Depends(get_current_user)):
    """List all modes for the authenticated user."""
    db = get_db()
    user_id = user["user_id"]

    # Seed built-in modes on first access if needed (cached in-memory)
    if user_id not in _seeded_users:
        await db.seed_built_in_modes(user_id)
        _seeded_users.add(user_id)

    modes = await db.get_modes(user_id)
    return modes


@router.post("", response_model=ModeResponse, status_code=201)
async def create_mode(body: ModeCreate, user: dict = Depends(get_current_user)):
    """Create a new custom mode."""
    db = get_db()
    user_id = user["user_id"]
    t0 = time.perf_counter()

    data = body.model_dump()
    data["quick_actions"] = [qa.model_dump() for qa in body.quick_actions]
    mode = await db.create_mode(user_id, data)
    if mode is None:
        raise HTTPException(status_code=500, detail="Failed to create mode")

    # Non-blocking tracing — fire-and-forget, never slows/blocks the response
    try:
        tracer = get_tracing_service()
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        ctx = await tracer.start_trace(
            name="mode_create",
            run_type="chain",
            user_id=user_id,
            input_data={"mode_name": data.get("name"), "is_built_in": False},
            tags=["modes", "create"],
            metadata={"mode_id": mode.get("id"), "latency_ms": elapsed_ms},
        )
        await tracer.end_trace(ctx, output={"mode_id": mode.get("id"), "latency_ms": elapsed_ms})
    except Exception:
        logger.debug("Tracing failed for mode_create", exc_info=True)

    return mode


@router.put("/{mode_id}", response_model=ModeResponse)
async def update_mode(mode_id: str, body: ModeUpdate, user: dict = Depends(get_current_user)):
    """Update a mode. All modes (including built-in) are fully editable."""
    db = get_db()
    user_id = user["user_id"]
    t0 = time.perf_counter()

    data = body.model_dump(exclude_none=True)
    if "quick_actions" in data and data["quick_actions"] is not None:
        data["quick_actions"] = [qa.model_dump() if hasattr(qa, "model_dump") else qa for qa in data["quick_actions"]]

    mode = await db.update_mode(user_id, mode_id, data)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")

    # Non-blocking tracing
    try:
        tracer = get_tracing_service()
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        fields_updated = list(data.keys())
        ctx = await tracer.start_trace(
            name="mode_update",
            run_type="chain",
            user_id=user_id,
            input_data={"mode_id": mode_id, "fields_updated": fields_updated},
            tags=["modes", "update"],
            metadata={"mode_id": mode_id, "latency_ms": elapsed_ms},
        )
        await tracer.end_trace(ctx, output={"mode_id": mode_id, "fields_updated": fields_updated, "latency_ms": elapsed_ms})
    except Exception:
        logger.debug("Tracing failed for mode_update", exc_info=True)

    return mode


@router.delete("/{mode_id}", status_code=204)
async def delete_mode(mode_id: str, user: dict = Depends(get_current_user)):
    """Delete any mode (including built-in)."""
    db = get_db()
    user_id = user["user_id"]
    t0 = time.perf_counter()

    existing = await db.get_mode(mode_id, user_id)
    if existing is None:
        raise HTTPException(status_code=404, detail="Mode not found")

    deleted = await db.delete_mode(user_id, mode_id)
    if not deleted:
        raise HTTPException(status_code=500, detail="Failed to delete mode")

    # Non-blocking tracing
    try:
        tracer = get_tracing_service()
        elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
        ctx = await tracer.start_trace(
            name="mode_delete",
            run_type="chain",
            user_id=user_id,
            input_data={"mode_id": mode_id, "mode_name": existing.get("name")},
            tags=["modes", "delete"],
            metadata={"mode_id": mode_id, "was_built_in": existing.get("is_built_in", False), "latency_ms": elapsed_ms},
        )
        await tracer.end_trace(ctx, output={"mode_id": mode_id, "deleted": True, "latency_ms": elapsed_ms})
    except Exception:
        logger.debug("Tracing failed for mode_delete", exc_info=True)


# ── Built-in mode system prompts (read-only display) ─────────────────────
# Must stay in sync with routers/chat.py BUILT_IN_MODE_PROMPTS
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


class SystemPromptBody(BaseModel):
    """Body for setting a mode's system prompt."""
    prompt: str


@router.get("/{mode_id}/system-prompt")
async def get_mode_system_prompt(mode_id: str, user: dict = Depends(get_current_user)):
    """Get the system prompt text associated with a mode."""
    db = get_db()
    user_id = user["user_id"]

    mode = await db.get_mode(mode_id, user_id)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")

    # Check for user-customized system prompt first (takes priority over hardcoded)
    if mode.get("system_prompt_id"):
        sp = await db.get_system_prompt(mode["system_prompt_id"], user_id=user_id)
        if sp and sp.get("prompt"):
            return {
                "mode_id": mode_id,
                "system_prompt_id": mode["system_prompt_id"],
                "prompt": sp["prompt"],
                "is_built_in": mode.get("is_built_in", False),
            }

    # Fallback: built-in mode hardcoded prompt
    if mode.get("is_built_in") and mode["id"] in BUILT_IN_MODE_PROMPTS:
        return {
            "mode_id": mode_id,
            "system_prompt_id": None,
            "prompt": BUILT_IN_MODE_PROMPTS[mode["id"]],
            "is_built_in": True,
        }

    return {
        "mode_id": mode_id,
        "system_prompt_id": None,
        "prompt": "",
        "is_built_in": mode.get("is_built_in", False),
    }


@router.put("/{mode_id}/system-prompt")
async def set_mode_system_prompt(mode_id: str, body: SystemPromptBody, user: dict = Depends(get_current_user)):
    """Create or update the system prompt linked to a mode."""
    db = get_db()
    user_id = user["user_id"]

    mode = await db.get_mode(mode_id, user_id)
    if mode is None:
        raise HTTPException(status_code=404, detail="Mode not found")
    prompt_text = body.prompt.strip()
    now = datetime.now(timezone.utc).isoformat()

    if mode.get("system_prompt_id"):
        # Update existing system prompt
        sp_id = mode["system_prompt_id"]
        if prompt_text:
            await db.update_system_prompt(sp_id, {"prompt": prompt_text, "name": f"Mode: {mode['name']}"}, user_id=user_id)
        else:
            # Empty prompt — unlink and delete
            await db.delete_system_prompt(sp_id, user_id=user_id)
            await db.update_mode(user_id, mode_id, {"system_prompt_id": None})
        return {"mode_id": mode_id, "system_prompt_id": sp_id if prompt_text else None, "prompt": prompt_text}
    else:
        if not prompt_text:
            return {"mode_id": mode_id, "system_prompt_id": None, "prompt": ""}
        # Create a new system prompt and link it
        sp_data = {
            "id": str(uuid.uuid4()),
            "user_id": user_id,
            "name": f"Mode: {mode['name']}",
            "prompt": prompt_text,
            "is_default": False,
            "mode": mode["name"].lower(),
            "created_at": now,
            "updated_at": now,
        }
        created = await db.create_system_prompt(sp_data)
        sp_id = created["id"] if created else sp_data["id"]
        await db.update_mode(user_id, mode_id, {"system_prompt_id": sp_id})
        return {"mode_id": mode_id, "system_prompt_id": sp_id, "prompt": prompt_text}
