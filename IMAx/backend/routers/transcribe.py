"""Transcription router — converts audio (base64 WAV) to text via STT provider."""

import base64
import io
import logging
from typing import Optional

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/transcribe", tags=["transcribe"])


class TranscribeRequest(BaseModel):
    """Request body for transcription."""
    audio_base64: str  # Base64-encoded WAV audio
    provider: str = "openai"  # STT provider: openai, groq, deepgram
    api_key: Optional[str] = None  # User-provided API key
    model: Optional[str] = None  # e.g. "whisper-1", "whisper-large-v3"
    language: Optional[str] = None  # ISO 639-1 language code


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
    "openai": "whisper-1",
    "groq": "whisper-large-v3-turbo",
    "deepgram": "nova-2",
}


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
async def transcribe_audio(req: TranscribeRequest):
    """Transcribe base64-encoded WAV audio using the specified STT provider."""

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
        raise
    except Exception as e:
        logger.error(f"Transcription failed ({req.provider}): {e}")
        raise HTTPException(status_code=500, detail=f"Transcription failed: {e}")

    return TranscribeResponse(
        text=text.strip(),
        provider=req.provider,
        model=model,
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
