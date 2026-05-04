import os
from pathlib import Path
from typing import Optional

from pydantic_settings import BaseSettings

# Resolve the backend directory so env_file works regardless of CWD
_BACKEND_DIR = Path(__file__).resolve().parent.parent


def _default_sqlite_path() -> str:
    if os.getenv("VERCEL"):
        return "/tmp/imax.db"
    return "imax.db"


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
    cors_origins: list[str] = [
        "http://localhost:1420",
        "http://127.0.0.1:1420",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "tauri://localhost",
        "http://tauri.localhost",
    ]
    cors_origin_regex: str | None = (
        r"^(https?://(localhost|tauri\.localhost|127\.0\.0\.1)(:\d+)?|tauri://localhost)$"
    )
    backend_public_url: str = ""
    auth_email_redirect_to: str = ""
    auth_google_desktop_redirect_uri: str = "imax://auth/callback"
    auth_browser_redirect_uri: str = "http://localhost:3000/auth/callback"

    # Encryption
    encryption_key: str = ""

    # SQLite (local primary storage)
    sqlite_path: str = _default_sqlite_path()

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
        extra = "ignore"


settings = Settings()
