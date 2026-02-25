"""Profile router — CRUD for user profile with avatar upload."""

import logging
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel
from typing import Optional
from services.database_service import get_db
from services.auth_middleware import get_current_user

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/profile", tags=["profile"])


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    bio: Optional[str] = None
    company: Optional[str] = None
    job_title: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    website: Optional[str] = None
    avatar_url: Optional[str] = None


class AvatarUploadRequest(BaseModel):
    """Base64-encoded image data (e.g. 'data:image/png;base64,...')."""
    avatar_base64: str


@router.get("")
async def get_profile(user: dict = Depends(get_current_user)):
    """Get the current user's profile (creates one if needed)."""
    db = get_db()
    profile = await db.get_or_create_profile(user["user_id"])
    return profile


@router.patch("")
async def update_profile(
    body: ProfileUpdateRequest,
    user: dict = Depends(get_current_user),
):
    """Update profile fields (name, email, bio, company, etc.)."""
    db = get_db()
    profile = await db.get_or_create_profile(user["user_id"])
    data = body.model_dump(exclude_none=True)
    if not data:
        return profile
    updated = await db.update_profile(profile["id"], data)
    return updated


@router.post("/avatar")
async def upload_avatar(
    body: AvatarUploadRequest,
    user: dict = Depends(get_current_user),
):
    """Upload a cropped avatar image as base64."""
    db = get_db()
    profile = await db.get_or_create_profile(user["user_id"])

    # Validate base64 data (basic check)
    if not body.avatar_base64:
        raise HTTPException(400, "No avatar data provided")

    # Limit avatar size to ~2MB of base64 data
    if len(body.avatar_base64) > 2 * 1024 * 1024:
        raise HTTPException(400, "Avatar image too large (max 2MB)")

    updated = await db.update_profile_avatar(profile["id"], body.avatar_base64)
    return {"status": "ok", "avatar_base64": updated.get("avatar_base64", "")[:100] + "..."}
