"""Text-to-Speech router — converts text to audio via TTS provider with tracing and cost tracking."""

import base64
import io
import logging
import time
import uuid
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from config.pricing import get_tts_cost
from config.settings import settings
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.tracing_service import get_tracing_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/tts", tags=["tts"])


class TTSRequest(BaseModel):
    """Request body for text-to-speech."""
    text: str  # Text to synthesize
    provider: str = "openai"  # TTS provider: openai, groq, deepgram
    api_key: Optional[str] = None  # User-provided API key
    model: Optional[str] = None  # e.g. "tts-1", "tts-1-hd", "aura-2"
    voice: Optional[str] = None  # Voice ID (e.g. "alloy", "echo", "nova")
    speed: Optional[float] = None  # Speed multiplier (0.25–4.0 for OpenAI)
    session_id: Optional[str] = None  # Link trace to session
    conversation_id: Optional[str] = None  # Link trace to conversation


class TTSResponse(BaseModel):
    """Response from text-to-speech."""
    audio_base64: str  # Base64-encoded audio (mp3)
    provider: str
    model: str
    content_type: str = "audio/mpeg"
    character_count: int
    cost_usd: float = 0.0


# ── Provider endpoints ───────────────────────────────────────────────

TTS_ENDPOINTS = {
    "openai": "https://api.openai.com/v1/audio/speech",
    "groq": "https://api.groq.com/openai/v1/audio/speech",
    "deepgram": "https://api.deepgram.com/v1/speak",
}

TTS_DEFAULT_MODELS = {
    "openai": "tts-1",
    "groq": "orpheus-english",
    "deepgram": "aura-2",
}

TTS_DEFAULT_VOICES = {
    "openai": "alloy",
    "groq": "orpheus-english",
    "deepgram": "aura-asteria-en",
}


def _get_tts_api_key(provider: str, user_key: Optional[str] = None) -> str:
    """Get TTS API key — user-provided takes priority."""
    if user_key:
        return user_key

    key_map = {
        "openai": settings.openai_api_key,
        "groq": settings.groq_api_key,
    }
    return key_map.get(provider, "") or ""


@router.post("", response_model=TTSResponse)
async def text_to_speech(req: TTSRequest, user: dict = Depends(get_current_user)):
    """Convert text to speech audio using the specified TTS provider."""

    db = get_db()
    api_key = _get_tts_api_key(req.provider, req.api_key)
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail=f"No API key available for TTS provider '{req.provider}'. "
            "Please configure an API key in settings.",
        )

    if not req.text or not req.text.strip():
        raise HTTPException(status_code=400, detail="Text cannot be empty")

    model = req.model or TTS_DEFAULT_MODELS.get(req.provider, "tts-1")
    voice = req.voice or TTS_DEFAULT_VOICES.get(req.provider, "alloy")
    character_count = len(req.text)

    # ── Start tracing ───────────────────────────────────────────────
    tracer = get_tracing_service()
    trace_ctx = None
    tts_span_id = None
    try:
        trace_ctx = await tracer.start_trace(
            name="tts_synthesis",
            run_type="chain",
            user_id=user.get("user_id", ""),
            provider_key=req.provider,
            model=model,
            session_id=req.session_id,
            conversation_id=req.conversation_id,
            input_data={
                "provider": req.provider,
                "model": model,
                "voice": voice,
                "character_count": character_count,
                "text_preview": req.text[:200],
            },
            tags=["tts", req.provider],
            metadata={"character_count": character_count, "voice": voice},
        )
        tts_span_id = await tracer.start_span(
            trace_ctx,
            name=f"tts.{req.provider}.{model}",
            span_type="llm",
            input_data={
                "provider": req.provider,
                "model": model,
                "voice": voice,
                "character_count": character_count,
            },
        )
    except Exception as e:
        logger.warning(f"Failed to start TTS tracing: {e}")

    start_time = time.monotonic()

    try:
        if req.provider in ("openai", "groq"):
            audio_bytes, content_type = await _tts_openai_compatible(
                endpoint=TTS_ENDPOINTS[req.provider],
                api_key=api_key,
                text=req.text,
                model=model,
                voice=voice,
                speed=req.speed,
            )
        elif req.provider == "deepgram":
            audio_bytes, content_type = await _tts_deepgram(
                api_key=api_key,
                text=req.text,
                model=model,
            )
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported TTS provider: {req.provider}",
            )
    except HTTPException:
        latency_ms = int((time.monotonic() - start_time) * 1000)
        if trace_ctx and tts_span_id:
            try:
                await tracer.end_span(trace_ctx, tts_span_id, status="error", error="TTS API error")
                await tracer.end_trace(trace_ctx, status="error", error="TTS API error")
            except Exception:
                pass
        raise
    except Exception as e:
        logger.error(f"TTS synthesis failed ({req.provider}): {e}")
        if trace_ctx and tts_span_id:
            try:
                await tracer.end_span(trace_ctx, tts_span_id, status="error", error=str(e))
                await tracer.end_trace(trace_ctx, status="error", error=str(e))
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=f"TTS synthesis failed: {e}")

    latency_ms = int((time.monotonic() - start_time) * 1000)
    audio_base64 = base64.b64encode(audio_bytes).decode("utf-8")
    audio_size_kb = len(audio_bytes) / 1024

    # ── Calculate cost ──────────────────────────────────────────────
    cost_usd = get_tts_cost(req.provider, model, character_count)

    # ── Log cost ────────────────────────────────────────────────────
    cost_log_id = str(uuid.uuid4())
    try:
        await db.create_cost_log({
            "id": cost_log_id,
            "request_type": "tts_synthesis",
            "model": model,
            "session_mode": req.provider,
            "provider_key": req.provider,
            "conversation_id": req.conversation_id,
            "word_count": len(req.text.split()),
            "cost_usd": float(cost_usd),
            "latency_ms": latency_ms,
            "success": True,
            "user_id": user.get("user_id", ""),
            "metadata": {
                "trace_id": trace_ctx.trace_id if trace_ctx else None,
                "character_count": character_count,
                "voice": voice,
            },
        })
    except Exception as e:
        logger.warning(f"Failed to log TTS cost: {e}")
        cost_log_id = None

    # ── End tracing with success + cost_log link ───────────────────
    if trace_ctx and tts_span_id:
        try:
            await tracer.end_span(
                trace_ctx,
                tts_span_id,
                status="success",
                output={"audio_size_kb": round(audio_size_kb, 1), "content_type": content_type},
                cost_usd=float(cost_usd),
            )
            await tracer.end_trace(
                trace_ctx,
                status="success",
                output={"audio_size_kb": round(audio_size_kb, 1), "content_type": content_type},
                cost_log_id=cost_log_id,
            )
        except Exception as e:
            logger.warning(f"Failed to end TTS tracing: {e}")

    logger.info(
        f"TTS synthesis: provider={req.provider} model={model} voice={voice} "
        f"chars={character_count} audio={audio_size_kb:.1f}KB "
        f"cost=${cost_usd:.6f} latency={latency_ms}ms"
    )

    return TTSResponse(
        audio_base64=audio_base64,
        provider=req.provider,
        model=model,
        content_type=content_type,
        character_count=character_count,
        cost_usd=float(cost_usd),
    )


# ── Provider implementations ────────────────────────────────────────


async def _tts_openai_compatible(
    endpoint: str,
    api_key: str,
    text: str,
    model: str,
    voice: str,
    speed: Optional[float] = None,
) -> tuple[bytes, str]:
    """Synthesize speech using OpenAI-compatible API (OpenAI, Groq)."""
    payload: dict = {
        "model": model,
        "input": text,
        "voice": voice,
        "response_format": "mp3",
    }
    if speed is not None:
        payload["speed"] = speed

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            endpoint,
            headers={
                "Authorization": f"Bearer {api_key}",
                "Content-Type": "application/json",
            },
            json=payload,
        )

    if resp.status_code != 200:
        logger.error(f"TTS API error ({resp.status_code}): {resp.text[:200]}")
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"TTS API error: {resp.text[:200]}",
        )

    content_type = resp.headers.get("content-type", "audio/mpeg")
    return resp.content, content_type


async def _tts_deepgram(
    api_key: str,
    text: str,
    model: str,
) -> tuple[bytes, str]:
    """Synthesize speech using Deepgram API."""
    params = {"model": model}

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            TTS_ENDPOINTS["deepgram"],
            headers={
                "Authorization": f"Token {api_key}",
                "Content-Type": "application/json",
            },
            params=params,
            json={"text": text},
        )

    if resp.status_code != 200:
        logger.error(f"Deepgram TTS error ({resp.status_code}): {resp.text[:200]}")
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"Deepgram TTS error: {resp.text[:200]}",
        )

    content_type = resp.headers.get("content-type", "audio/mpeg")
    return resp.content, content_type
