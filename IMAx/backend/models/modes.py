"""Pydantic models for modes CRUD operations."""

from typing import Optional
from pydantic import BaseModel, Field


class QuickAction(BaseModel):
    """A quick action button within a mode."""
    id: str
    label: str
    prompt: str
    icon: str = "sparkles"  # Lucide icon name


class ModeCreate(BaseModel):
    """Request body for creating a new mode."""
    name: str = Field(..., min_length=1, max_length=100)
    description: Optional[str] = None
    system_prompt_id: Optional[str] = None
    quick_actions: list[QuickAction] = Field(default_factory=list, max_length=10)


class ModeUpdate(BaseModel):
    """Request body for updating a mode."""
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    system_prompt_id: Optional[str] = None
    quick_actions: Optional[list[QuickAction]] = Field(None, max_length=10)
    is_active: Optional[bool] = None
    sort_order: Optional[int] = None


class ModeResponse(BaseModel):
    """Response body for a mode."""
    id: str
    user_id: str
    name: str
    description: Optional[str] = None
    system_prompt_id: Optional[str] = None
    quick_actions: list[QuickAction] = Field(default_factory=list)
    is_built_in: bool = False
    is_active: bool = True
    sort_order: int = 0
    created_at: str
    updated_at: str
