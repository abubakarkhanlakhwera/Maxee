"""Transcription router — converts audio (base64 WAV) to text via STT provider."""

import base64
import io
import logging
import struct
import time
import uuid
from typing import Optional

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from config.pricing import get_stt_cost
from config.settings import settings
from services.database_service import get_db
from services.auth_middleware import get_current_user
from services.tracing_service import get_tracing_service

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/transcribe", tags=["transcribe"])


class TranscribeRequest(BaseModel):
    """Request body for transcription."""
    audio_base64: str  # Base64-encoded WAV audio
    provider: str = "openai"  # STT provider: openai, groq, deepgram
    api_key: Optional[str] = None  # User-provided API key
    model: Optional[str] = None  # e.g. "whisper-1", "whisper-large-v3"
    language: Optional[str] = None  # ISO 639-1 language code
    session_id: Optional[str] = None  # Link trace to session
    conversation_id: Optional[str] = None  # Link trace to conversation


class TranscribeResponse(BaseModel):
    """Response from transcription."""
    text: str
    provider: str
    model: str
    duration_seconds: Optional[float] = None


# ── Provider endpoints ───────────────────────────────────────────────

STT_ENDPOINTS = {
    "openai": "https://api.openai.com/v1/audio/transcriptions",
    "groq": "https://api.groq.com/openai/v1/audio/transcriptions",
    "deepgram": "https://api.deepgram.com/v1/listen",
}

STT_DEFAULT_MODELS = {
    "openai": "gpt-4o-mini-transcribe",
    "groq": "whisper-large-v3-turbo",
    "deepgram": "nova-2",
}


def _estimate_audio_duration(audio_bytes: bytes) -> float:
    """Estimate audio duration in seconds from WAV/raw audio bytes.

    Parses WAV header if present (RIFF header → sample rate, channels, bits_per_sample).
    Falls back to assuming 16kHz mono 16-bit PCM for non-WAV data.
    """
    try:
        if len(audio_bytes) >= 44 and audio_bytes[:4] == b"RIFF":
            # Standard WAV header: bytes 22-23 = num_channels, 24-27 = sample_rate, 34-35 = bits_per_sample
            num_channels = struct.unpack_from("<H", audio_bytes, 22)[0]
            sample_rate = struct.unpack_from("<I", audio_bytes, 24)[0]
            bits_per_sample = struct.unpack_from("<H", audio_bytes, 34)[0]
            bytes_per_sample = max(bits_per_sample // 8, 1)
            data_size = len(audio_bytes) - 44  # Approximate data after header
            if sample_rate > 0 and num_channels > 0 and bytes_per_sample > 0:
                return data_size / (sample_rate * num_channels * bytes_per_sample)
    except Exception:
        pass

    # Fallback: assume 16kHz mono 16-bit PCM
    return len(audio_bytes) / (16000 * 1 * 2)


def _get_stt_api_key(provider: str, user_key: Optional[str] = None) -> str:
    """Get STT API key — user-provided takes priority."""
    if user_key:
        return user_key

    key_map = {
        "openai": settings.openai_api_key,
        "groq": settings.groq_api_key,
    }
    return key_map.get(provider, "") or ""


@router.post("", response_model=TranscribeResponse)
async def transcribe_audio(req: TranscribeRequest, user: dict = Depends(get_current_user)):
    """Transcribe base64-encoded WAV audio using the specified STT provider."""

    db = get_db()
    api_key = _get_stt_api_key(req.provider, req.api_key)
    if not api_key:
        raise HTTPException(
            status_code=400,
            detail=f"No API key available for STT provider '{req.provider}'. "
            "Please configure an API key in settings.",
        )

    # Decode base64 audio
    try:
        audio_bytes = base64.b64decode(req.audio_base64)
    except Exception as e:
        logger.error(f"Failed to decode base64 audio: {e}")
        raise HTTPException(status_code=400, detail="Invalid base64 audio data")

    if len(audio_bytes) < 100:
        raise HTTPException(status_code=400, detail="Audio data too small")

    model = req.model or STT_DEFAULT_MODELS.get(req.provider, "whisper-1")
    audio_size_kb = len(audio_bytes) / 1024
    audio_duration_sec = _estimate_audio_duration(audio_bytes)

    # ── Start tracing ───────────────────────────────────────────────
    tracer = get_tracing_service()
    trace_ctx = None
    stt_span_id = None
    try:
        trace_ctx = await tracer.start_trace(
            name="stt_transcription",
            run_type="chain",
            user_id=user.get("user_id", ""),
            provider_key=req.provider,
            model=model,
            session_id=req.session_id,
            conversation_id=req.conversation_id,
            input_data={
                "provider": req.provider,
                "model": model,
                "audio_size_kb": round(audio_size_kb, 1),
                "audio_duration_sec": round(audio_duration_sec, 2),
                "language": req.language,
            },
            tags=["stt", req.provider],
            metadata={"audio_size_kb": round(audio_size_kb, 1), "audio_duration_sec": round(audio_duration_sec, 2)},
        )
        stt_span_id = await tracer.start_span(
            trace_ctx,
            name=f"stt.{req.provider}.{model}",
            span_type="llm",
            input_data={
                "provider": req.provider,
                "model": model,
                "audio_size_kb": round(audio_size_kb, 1),
                "audio_duration_sec": round(audio_duration_sec, 2),
            },
        )
    except Exception as e:
        logger.warning(f"Failed to start STT tracing: {e}")

    start_time = time.monotonic()

    try:
        if req.provider in ("openai", "groq"):
            text = await _transcribe_openai_compatible(
                endpoint=STT_ENDPOINTS[req.provider],
                api_key=api_key,
                audio_bytes=audio_bytes,
                model=model,
                language=req.language,
            )
        elif req.provider == "deepgram":
            text = await _transcribe_deepgram(
                api_key=api_key,
                audio_bytes=audio_bytes,
                model=model,
                language=req.language,
            )
        else:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported STT provider: {req.provider}",
            )
    except HTTPException:
        # End trace with error status
        latency_ms = int((time.monotonic() - start_time) * 1000)
        if trace_ctx and stt_span_id:
            try:
                await tracer.end_span(trace_ctx, stt_span_id, status="error", error="STT API error")
                await tracer.end_trace(trace_ctx, status="error", error="STT API error")
            except Exception:
                pass
        raise
    except Exception as e:
        logger.error(f"Transcription failed ({req.provider}): {e}")
        if trace_ctx and stt_span_id:
            try:
                await tracer.end_span(trace_ctx, stt_span_id, status="error", error=str(e))
                await tracer.end_trace(trace_ctx, status="error", error=str(e))
            except Exception:
                pass
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")

    latency_ms = int((time.monotonic() - start_time) * 1000)
    result_text = text.strip()

    # ── Calculate cost ──────────────────────────────────────────────
    cost_usd = get_stt_cost(req.provider, model, audio_duration_sec)

    # ── Log cost ────────────────────────────────────────────────────
    cost_log_id = str(uuid.uuid4())
    try:
        await db.create_cost_log({
            "id": cost_log_id,
            "request_type": "stt_transcription",
            "model": model,
            "session_mode": req.provider,
            "provider_key": req.provider,
            "conversation_id": req.conversation_id,
            "audio_duration_sec": round(audio_duration_sec, 2),
            "word_count": len(result_text.split()),
            "cost_usd": float(cost_usd),
            "latency_ms": latency_ms,
            "success": True,
            "user_id": user.get("user_id", ""),
            "metadata": {"trace_id": trace_ctx.trace_id} if trace_ctx else {},
        })
    except Exception as e:
        logger.warning(f"Failed to log STT cost: {e}")
        cost_log_id = None

    # ── End tracing with success + cost_log link ───────────────────
    if trace_ctx and stt_span_id:
        try:
            await tracer.end_span(
                trace_ctx,
                stt_span_id,
                status="success",
                output={"text_length": len(result_text), "text_preview": result_text[:100]},
                cost_usd=float(cost_usd),
            )
            await tracer.end_trace(
                trace_ctx,
                status="success",
                output={"text": result_text[:200], "text_length": len(result_text)},
                cost_log_id=cost_log_id,
            )
        except Exception as e:
            logger.warning(f"Failed to end STT tracing: {e}")

    logger.info(
        f"STT transcription: provider={req.provider} model={model} "
        f"audio={audio_size_kb:.1f}KB duration={audio_duration_sec:.1f}s "
        f"cost=${cost_usd:.6f} latency={latency_ms}ms text_len={len(result_text)}"
    )

    return TranscribeResponse(
        text=result_text,
        provider=req.provider,
        model=model,
        duration_seconds=round(audio_duration_sec, 2),
    )


async def _transcribe_openai_compatible(
    endpoint: str,
    api_key: str,
    audio_bytes: bytes,
    model: str,
    language: Optional[str] = None,
) -> str:
    """Transcribe using OpenAI-compatible API (OpenAI, Groq)."""
    files = {"file": ("audio.wav", io.BytesIO(audio_bytes), "audio/wav")}
    data = {"model": model}
    if language:
        data["language"] = language

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            endpoint,
            headers={"Authorization": f"Bearer {api_key}"},
            files=files,
            data=data,
        )

    if resp.status_code != 200:
        logger.error(f"STT API error ({resp.status_code}): {resp.text}")
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"STT API error: {resp.text[:200]}",
        )

    result = resp.json()
    return result.get("text", "")


async def _transcribe_deepgram(
    api_key: str,
    audio_bytes: bytes,
    model: str,
    language: Optional[str] = None,
) -> str:
    """Transcribe using Deepgram API."""
    params = {"model": model, "smart_format": "true"}
    if language:
        params["language"] = language

    async with httpx.AsyncClient(timeout=60.0) as client:
        resp = await client.post(
            STT_ENDPOINTS["deepgram"],
            headers={
                "Authorization": f"Token {api_key}",
                "Content-Type": "audio/wav",
            },
            params=params,
            content=audio_bytes,
        )

    if resp.status_code != 200:
        logger.error(f"Deepgram API error ({resp.status_code}): {resp.text}")
        raise HTTPException(
            status_code=resp.status_code,
            detail=f"Deepgram API error: {resp.text[:200]}",
        )

    result = resp.json()
    try:
        text = result["results"]["channels"][0]["alternatives"][0]["transcript"]
    except (KeyError, IndexError):
        text = ""
    return text
