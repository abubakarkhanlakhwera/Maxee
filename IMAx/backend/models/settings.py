"""
Pydantic models for user settings, sync queue, and additional entities.
"""

from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class UserSettingsResponse(BaseModel):
    id: str
    user_id: Optional[str] = None
    theme: str = "dark"
    preferred_model: Optional[str] = "gpt-4o"
    language: Optional[str] = "English"
    response_length: Optional[str] = "auto"
    auto_scroll: bool = True
    overlay_opacity: Optional[float] = 0.95
    overlay_width: Optional[int] = 600
    autostart: bool = False
    always_on_top: bool = True
    app_icon_visible: bool = True
    backend_url: Optional[str] = "http://localhost:8000"
    selected_provider_key: Optional[str] = None
    selected_model: Optional[str] = None
    selected_system_prompt_id: Optional[str] = None
    supabase_url: Optional[str] = None
    supabase_anon_key: Optional[str] = None
    supabase_sync_enabled: bool = False
    supabase_sync_interval_sec: int = 30
    sync_status: str = "local_only"
    created_at: str
    updated_at: str


class UserSettingsUpdate(BaseModel):
    theme: Optional[str] = None
    preferred_model: Optional[str] = None
    language: Optional[str] = None
    response_length: Optional[str] = None
    auto_scroll: Optional[bool] = None
    overlay_opacity: Optional[float] = None
    overlay_width: Optional[int] = None
    autostart: Optional[bool] = None
    always_on_top: Optional[bool] = None
    app_icon_visible: Optional[bool] = None
    backend_url: Optional[str] = None
    selected_provider_key: Optional[str] = None
    selected_model: Optional[str] = None
    selected_system_prompt_id: Optional[str] = None
    supabase_url: Optional[str] = None
    supabase_anon_key: Optional[str] = None
    supabase_sync_enabled: Optional[bool] = None
    supabase_sync_interval_sec: Optional[int] = None


class SyncQueueItem(BaseModel):
    id: str
    table_name: str
    record_id: str
    operation: str  # 'insert', 'update', 'delete'
    payload: Optional[str] = None  # JSON-serialized record
    retry_count: int = 0
    max_retries: int = 5
    error_message: Optional[str] = None
    created_at: str
