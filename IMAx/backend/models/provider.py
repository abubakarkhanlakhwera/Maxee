from pydantic import BaseModel, Field
from typing import Optional


class SystemPromptCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    prompt: str = Field(..., min_length=1)
    is_default: bool = False


class SystemPromptUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    prompt: Optional[str] = Field(None, min_length=1)
    is_default: Optional[bool] = None


class SystemPromptResponse(BaseModel):
    id: str
    name: str
    prompt: str
    is_default: bool
    usage_count: int
    user_id: Optional[str] = None
    sync_status: str = "local_only"
    created_at: str
    updated_at: str


class ProviderConfigCreate(BaseModel):
    provider_key: str
    display_name: str
    provider_type: str = "builtin"
    curl_template: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None
    base_url: Optional[str] = None
    response_content_path: str = "choices[0].message.content"
    supports_streaming: bool = True
    supports_images: bool = False
    variables: dict = {}


class ProviderConfigUpdate(BaseModel):
    display_name: Optional[str] = None
    curl_template: Optional[str] = None
    api_key: Optional[str] = None
    model: Optional[str] = None
    base_url: Optional[str] = None
    response_content_path: Optional[str] = None
    supports_streaming: Optional[bool] = None
    supports_images: Optional[bool] = None
    is_active: Optional[bool] = None
    variables: Optional[dict] = None


class ProviderConfigResponse(BaseModel):
    id: str
    provider_key: str
    display_name: str
    provider_type: str
    model: Optional[str]
    base_url: Optional[str]
    response_content_path: str
    supports_streaming: bool
    supports_images: bool
    is_active: bool
    variables: dict
    has_api_key: bool = False
    user_id: Optional[str] = None
    sync_status: str = "local_only"
    created_at: str
    updated_at: str


class ApiKeyPoolCreate(BaseModel):
    provider_key: str
    api_key: str
    label: Optional[str] = None


class ApiKeyPoolResponse(BaseModel):
    id: str
    provider_key: str
    label: Optional[str]
    is_active: bool
    last_used_at: Optional[str]
    total_requests: int
    total_cost_usd: float
    user_id: Optional[str] = None
    sync_status: str = "local_only"
    created_at: str
