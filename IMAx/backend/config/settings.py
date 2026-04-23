from pathlib import Path
from pydantic_settings import BaseSettings
from pydantic import field_validator
from typing import Optional
import os
import json

# Resolve the backend directory so env_file works regardless of CWD
_BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Supabase
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_jwt_secret: str = ""

    # Server
    host: str = "127.0.0.1"
    port: int = 8000
    backend_public_url: Optional[str] = None
    auth_email_redirect_to: Optional[str] = None
    auth_google_desktop_redirect_uri: str = "imax://auth/callback"
    cors_origins: list[str] = [
        "http://localhost:1420",
        "http://localhost:5173",
        "tauri://localhost",
        "http://tauri.localhost",
    ]
    cors_origin_regex: Optional[str] = (
        r"^(https?://(localhost|tauri\.localhost|127\.0\.0\.1)(:\d+)?|tauri://localhost)$"
    )

    # Encryption
    encryption_key: str = ""

    # SQLite (local primary storage)
    sqlite_path: str = "imax.db"

    # Supabase Sync (optional cloud sync)
    supabase_sync_interval_sec: int = 30

    # Default provider keys (optional - users can set their own)
    openai_api_key: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    google_api_key: Optional[str] = None
    groq_api_key: Optional[str] = None
    mistral_api_key: Optional[str] = None
    cohere_api_key: Optional[str] = None
    perplexity_api_key: Optional[str] = None
    openrouter_api_key: Optional[str] = None

    class Config:
        env_file = str(_BACKEND_DIR / ".env")
        env_file_encoding = "utf-8"

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _parse_cors_origins(cls, value):
        """Accept CORS_ORIGINS as JSON array or comma-separated string."""
        if value is None:
            return value
        if isinstance(value, list):
            return value
        if isinstance(value, str):
            v = value.strip()
            if not v:
                return []
            if v.startswith("["):
                try:
                    parsed = json.loads(v)
                    if isinstance(parsed, list):
                        return [str(item).strip() for item in parsed if str(item).strip()]
                except json.JSONDecodeError:
                    pass
            return [item.strip() for item in v.split(",") if item.strip()]
        return value

    @field_validator("sqlite_path", mode="before")
    @classmethod
    def _serverless_sqlite_path(cls, value):
        """Normalize SQLite path to a deterministic absolute location."""
        raw = (str(value).strip() if value is not None else "") or "imax.db"
        if os.getenv("VERCEL") and raw in {"imax.db", "./imax.db"}:
            return "/tmp/imax.db"
        if os.path.isabs(raw):
            return raw

        # Resolve all relative SQLite paths from project root (IMAx/), not process CWD.
        return str((_BACKEND_DIR.parent / raw).resolve())


settings = Settings()
