from pydantic_settings import BaseSettings
from typing import Optional
import os


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""

    # Supabase
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""

    # Server
    host: str = "127.0.0.1"
    port: int = 8000
    cors_origins: list[str] = [
        "http://localhost:1420",
        "http://localhost:5173",
        "tauri://localhost",
    ]

    # Encryption
    encryption_key: str = ""

    # SQLite (local primary storage)
    sqlite_path: str = "imax.db"

    # Supabase Sync (optional cloud sync)
    supabase_sync_enabled: bool = False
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
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
