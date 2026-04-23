"""Provider configuration and API key management router — Supabase-first reads with SQLite fallback."""

import logging
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from models.provider import (
    ProviderConfigCreate,
    ProviderConfigUpdate,
    ProviderConfigResponse,
    ApiKeyPoolCreate,
    ApiKeyPoolResponse,
)
from services.database_service import get_db
from services.encryption import encrypt_api_key, decrypt_api_key
from services.cost_tracker import get_supported_providers
from services.auth_middleware import get_current_user
from services.ai_service import normalize_provider
from services.supabase_read_service import select_rows, SupabaseReadError
from config.settings import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/providers", tags=["providers"])


def _supabase_reads_enabled() -> bool:
    return bool(settings.supabase_url and settings.supabase_anon_key)


@router.get("/supported")
async def list_supported_providers():
    """List all built-in supported AI providers with models and pricing."""
    return {"providers": get_supported_providers()}


@router.get("/configs")
async def list_provider_configs(user: dict = Depends(get_current_user)):
    """List user's provider configurations."""
    if _supabase_reads_enabled():
        try:
            configs = await select_rows(
                "provider_configs",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "user_id": f"eq.{user['user_id']}",
                    "order": "updated_at.desc",
                },
            )
        except SupabaseReadError as e:
            logger.warning("Supabase list_provider_configs failed, falling back to SQLite: %s", e)
            db = get_db()
            configs = await db.list_provider_configs(user_id=user["user_id"])
    else:
        db = get_db()
        configs = await db.list_provider_configs(user_id=user["user_id"])

    # Don't expose encrypted keys, just indicate if one is set
    sanitized = []
    for cfg in configs:
        cfg["has_api_key"] = bool(cfg.get("api_key_encrypted"))
        cfg.pop("api_key_encrypted", None)
        cfg.pop("api_key_decrypted", None)
        sanitized.append(cfg)

    return {"configs": sanitized}


@router.post("/configs")
async def create_provider_config(body: ProviderConfigCreate, user: dict = Depends(get_current_user)):
    """Create a provider configuration."""
    db = get_db()
    data = body.model_dump(exclude={"api_key"})
    data["user_id"] = user["user_id"]

    if body.api_key:
        data["api_key_encrypted"] = encrypt_api_key(body.api_key)

    cfg = await db.create_provider_config(data)
    cfg["has_api_key"] = bool(cfg.get("api_key_encrypted"))
    cfg.pop("api_key_encrypted", None)
    cfg.pop("api_key_decrypted", None)
    return cfg


@router.patch("/configs/{config_id}")
async def update_provider_config(config_id: str, body: ProviderConfigUpdate, user: dict = Depends(get_current_user)):
    """Update a provider configuration."""
    db = get_db()
    data = body.model_dump(exclude_none=True, exclude={"api_key"})

    if body.api_key is not None:
        data["api_key_encrypted"] = encrypt_api_key(body.api_key)

    if not data:
        raise HTTPException(400, "No fields to update")

    cfg = await db.update_provider_config(config_id, data, user_id=user["user_id"])
    if not cfg:
        raise HTTPException(404, "Provider config not found")
    cfg["has_api_key"] = bool(cfg.get("api_key_encrypted"))
    cfg.pop("api_key_encrypted", None)
    cfg.pop("api_key_decrypted", None)
    return cfg


@router.delete("/configs/{config_id}")
async def delete_provider_config(config_id: str, user: dict = Depends(get_current_user)):
    """Delete a provider configuration."""
    db = get_db()
    deleted = await db.delete_provider_config(config_id, user_id=user["user_id"])
    if not deleted:
        raise HTTPException(404, "Provider config not found")
    return {"deleted": True}


# --- API Key Pool (rotation for rate limits - fixes Pluely issue #212) ---


@router.get("/keys")
async def list_api_keys(user: dict = Depends(get_current_user)):
    """List API keys in the key pool (masked)."""
    if _supabase_reads_enabled():
        try:
            raw_keys = await select_rows(
                "api_key_pool",
                access_token=user["access_token"],
                params={
                    "select": "*",
                    "user_id": f"eq.{user['user_id']}",
                    "order": "created_at.desc",
                },
            )
        except SupabaseReadError as e:
            logger.warning("Supabase list_api_keys failed, falling back to SQLite: %s", e)
            db = get_db()
            raw_keys = await db.list_api_keys(user_id=user["user_id"])
    else:
        db = get_db()
        raw_keys = await db.list_api_keys(user_id=user["user_id"])

    keys = []
    for key in raw_keys:
        # Mask the actual key
        encrypted = key.get("api_key_encrypted", "")
        if encrypted:
            try:
                decrypted = decrypt_api_key(encrypted)
                key["masked_key"] = decrypted[:8] + "..." + decrypted[-4:]
            except Exception:
                logger.warning("Failed to decrypt API key %s", key.get("id"))
                key["masked_key"] = "***"
        key.pop("api_key_encrypted", None)
        key.pop("api_key_decrypted", None)
        keys.append(key)

    return {"keys": keys}


@router.post("/keys")
async def add_api_key(body: ApiKeyPoolCreate, user: dict = Depends(get_current_user)):
    """Add an API key to the rotation pool."""
    db = get_db()
    data = {
        "provider_key": body.provider_key,
        "api_key_encrypted": encrypt_api_key(body.api_key),
        "label": body.label,
        "user_id": user["user_id"],
    }
    key = await db.create_api_key(data)
    key.pop("api_key_encrypted", None)
    key["masked_key"] = body.api_key[:8] + "..." + body.api_key[-4:]
    return key


@router.delete("/keys/{key_id}")
async def delete_api_key(key_id: str, user: dict = Depends(get_current_user)):
    """Remove an API key from the pool."""
    db = get_db()
    deleted = await db.delete_api_key(key_id, user_id=user["user_id"])
    if not deleted:
        raise HTTPException(404, "API key not found")
    return {"deleted": True}


@router.post("/keys/{key_id}/toggle")
async def toggle_api_key(key_id: str, user: dict = Depends(get_current_user)):
    """Enable/disable an API key."""
    db = get_db()
    # Get current state
    keys = await db.list_api_keys(user_id=user["user_id"])
    current = next((k for k in keys if k["id"] == key_id), None)
    if not current:
        raise HTTPException(404, "API key not found")

    new_status = not bool(current["is_active"])
    await db.update_api_key(key_id, {"is_active": new_status}, user_id=user["user_id"])
    return {"is_active": new_status}


# --- Provider Verification ------------------------------------------------


class VerifyProviderRequest(BaseModel):
    provider_key: str
    api_key: str
    model: str = ""


# Default lightweight model per provider — used when model field is empty
DEFAULT_VERIFY_MODELS = {
    "openai": "gpt-4.1-mini",
    "anthropic": "claude-haiku-4-5-20250415",
    "google": "gemini-2.5-flash",
    "groq": "llama-3.1-70b-versatile",
    "mistral": "mistral-large-latest",
    "cohere": "command-r",
    "perplexity": "sonar",
    "openrouter": "openai/gpt-4.1-mini",
    "xai": "grok-3-mini",
    "ollama": "llama3",
}


@router.post("/verify")
async def verify_provider(body: VerifyProviderRequest, user: dict = Depends(get_current_user)):
    """Send a tiny test request to check API key + model validity."""
    import time
    import httpx

    provider = normalize_provider(body.provider_key.lower())
    api_key = body.api_key
    model = body.model.strip() or DEFAULT_VERIFY_MODELS.get(provider, "")

    # Map provider → base URL + standard chat completions path
    PROVIDER_URLS = {
        "openai": "https://api.openai.com/v1/chat/completions",
        "anthropic": "https://api.anthropic.com/v1/messages",
        "google": f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}",
        "groq": "https://api.groq.com/openai/v1/chat/completions",
        "mistral": "https://api.mistral.ai/v1/chat/completions",
        "cohere": "https://api.cohere.com/v2/chat",
        "perplexity": "https://api.perplexity.ai/chat/completions",
        "openrouter": "https://openrouter.ai/api/v1/chat/completions",
        "xai": "https://api.x.ai/v1/chat/completions",
        "ollama": "http://localhost:11434/api/chat",
    }

    url = PROVIDER_URLS.get(provider)
    if not url:
        raise HTTPException(400, f"Unknown provider: {provider}")

    start = time.time()
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            if provider == "anthropic":
                resp = await client.post(
                    url,
                    headers={
                        "x-api-key": api_key,
                        "anthropic-version": "2023-06-01",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model,
                        "max_tokens": 5,
                        "messages": [{"role": "user", "content": "Hi"}],
                    },
                )
            elif provider == "google":
                resp = await client.post(
                    url,
                    headers={"content-type": "application/json"},
                    json={"contents": [{"parts": [{"text": "Hi"}]}]},
                )
            elif provider == "cohere":
                resp = await client.post(
                    url,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model,
                        "messages": [{"role": "user", "content": "Hi"}],
                        "max_tokens": 5,
                    },
                )
            elif provider == "ollama":
                resp = await client.post(
                    url,
                    json={"model": model, "messages": [{"role": "user", "content": "Hi"}], "stream": False},
                )
            elif provider == "openai":
                # OpenAI gpt-4.1+ uses max_completion_tokens
                resp = await client.post(
                    url,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model,
                        "max_completion_tokens": 5,
                        "messages": [{"role": "user", "content": "Hi"}],
                    },
                )
            else:
                # OpenAI-compatible format (groq, mistral, perplexity, openrouter, xai)
                resp = await client.post(
                    url,
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "content-type": "application/json",
                    },
                    json={
                        "model": model,
                        "max_tokens": 5,
                        "messages": [{"role": "user", "content": "Hi"}],
                    },
                )

        latency_ms = int((time.time() - start) * 1000)

        if resp.status_code < 300:
            return {
                "valid": True,
                "latency_ms": latency_ms,
                "status_code": resp.status_code,
            }
        else:
            detail = resp.text[:300]
            return {
                "valid": False,
                "latency_ms": latency_ms,
                "status_code": resp.status_code,
                "error": detail,
            }
    except httpx.TimeoutException:
        return {"valid": False, "error": "Request timed out (30s)", "latency_ms": 30000}
    except Exception as e:
        return {"valid": False, "error": str(e), "latency_ms": 0}
