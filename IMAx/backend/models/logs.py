from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime


class CostLogCreate(BaseModel):
    session_id: Optional[str] = None
    conversation_id: Optional[str] = None
    request_type: str = Field(
        ..., description="ai_completion, stt_whisper, etc."
    )
    model: str
    provider_key: str
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None
    audio_duration_sec: Optional[float] = None
    word_count: Optional[int] = None
    cost_usd: float
    latency_ms: int
    success: bool = True
    error_message: Optional[str] = None
    metadata: Optional[dict] = None
    user_id: Optional[str] = None


class CostLogResponse(BaseModel):
    id: str
    session_id: Optional[str]
    request_type: str
    model: str
    input_tokens: Optional[int]
    output_tokens: Optional[int]
    audio_duration_sec: Optional[float]
    cost_usd: float
    latency_ms: int
    success: bool
    error_message: Optional[str]
    user_id: Optional[str] = None
    sync_status: str = "local_only"
    created_at: str


class UsageSummary(BaseModel):
    total_requests: int = 0
    total_input_tokens: int = 0
    total_output_tokens: int = 0
    total_cost_usd: float = 0.0
    total_conversations: int = 0
    avg_latency_ms: float = 0.0
    models_used: dict[str, int] = {}
    daily_costs: list[dict] = []
    provider_breakdown: dict[str, dict] = {}


class CostDashboard(BaseModel):
    today: UsageSummary
    this_week: UsageSummary
    this_month: UsageSummary
    all_time: UsageSummary
