from pydantic import BaseModel, Field
from typing import Optional
from datetime import datetime
from enum import Enum
from uuid import UUID


class MessageRole(str, Enum):
    USER = "user"
    ASSISTANT = "assistant"
    SYSTEM = "system"


class AttachedFile(BaseModel):
    name: str
    type: str
    size: int
    data: str  # base64


class ChatMessage(BaseModel):
    role: MessageRole
    content: str
    attached_files: list[AttachedFile] = []


class ChatCompletionRequest(BaseModel):
    """Request for AI chat completion."""

    provider_key: str = Field(..., description="AI provider key (openai, anthropic, etc.)")
    model: str = Field(..., description="Model name")
    messages: list[ChatMessage] = Field(..., description="Conversation messages")
    system_prompt: Optional[str] = Field(None, description="System prompt")
    api_key: Optional[str] = Field(None, description="API key (overrides server default)")
    base_url: Optional[str] = Field(None, description="Custom base URL")
    conversation_id: Optional[str] = Field(None, description="Existing conversation to append to")
    session_id: Optional[str] = Field(None, description="Frontend session ID for linking traces to sessions")
    mode_id: Optional[str] = Field(None, description="Active mode ID — resolves mode system prompt on backend")
    temperature: float = Field(0.7, ge=0, le=2)
    max_tokens: Optional[int] = Field(None, ge=1)
    stream: bool = Field(True, description="Whether to stream the response")
    response_length: Optional[str] = Field(None, description="short/medium/auto")
    language: Optional[str] = Field(None, description="Response language")
    rapid: Optional[bool] = Field(None, description="Rapid screenshot mode — use detail:low for images, skip heavy processing")
    reasoning_effort: Optional[str] = Field(None, description="Reasoning effort for reasoning models: none, low, medium, high")
    web_search: Optional[bool] = Field(None, description="Enable web search (OpenAI Responses API)")

    # Custom provider fields
    curl_template: Optional[str] = Field(None, description="cURL template for custom providers")
    response_content_path: str = Field(
        "choices[0].message.content",
        description="JSON path to extract response content",
    )


class ChatCompletionResponse(BaseModel):
    """Non-streaming response."""

    conversation_id: str
    message_id: str
    content: str
    model: str
    provider: str
    input_tokens: int = 0
    output_tokens: int = 0
    total_tokens: int = 0
    cost_usd: float = 0.0
    latency_ms: int = 0
    finish_reason: Optional[str] = None


class StreamChunk(BaseModel):
    """Single chunk in a streaming response."""

    type: str  # "content", "metadata", "error", "done"
    content: Optional[str] = None
    metadata: Optional[dict] = None
    error: Optional[str] = None


class ConversationCreate(BaseModel):
    title: str = "New Conversation"
    system_prompt_id: Optional[str] = None
    provider_key: Optional[str] = None
    model: Optional[str] = None
    user_id: Optional[str] = None


class ConversationUpdate(BaseModel):
    title: Optional[str] = None
    pinned: Optional[bool] = None
    archived: Optional[bool] = None


class ConversationResponse(BaseModel):
    id: str
    title: str
    provider_key: Optional[str]
    model: Optional[str]
    message_count: int
    total_input_tokens: int
    total_output_tokens: int
    total_cost_usd: float
    pinned: bool
    archived: bool
    user_id: Optional[str] = None
    deleted_at: Optional[str] = None
    sync_status: str = "local_only"
    created_at: str
    updated_at: str


class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    attached_files: list = []
    input_tokens: Optional[int]
    output_tokens: Optional[int]
    cost_usd: Optional[float]
    model_used: Optional[str]
    provider_key: Optional[str]
    latency_ms: Optional[int]
    finish_reason: Optional[str]
    user_id: Optional[str] = None
    deleted_at: Optional[str] = None
    sync_status: str = "local_only"
    created_at: str
