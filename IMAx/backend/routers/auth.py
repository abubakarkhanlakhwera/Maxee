"""Auth router — proxy to Supabase Auth for multi-user sync."""

import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from typing import Optional
from services.supabase_service import create_supabase_client

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    email: str
    password: str
    supabase_url: str
    supabase_anon_key: str


class SignupRequest(BaseModel):
    email: str
    password: str
    supabase_url: str
    supabase_anon_key: str


class RefreshRequest(BaseModel):
    refresh_token: str
    supabase_url: Optional[str] = None
    supabase_anon_key: Optional[str] = None


@router.post("/login")
async def login(body: LoginRequest):
    """Authenticate with Supabase Auth."""
    try:
        client = create_supabase_client(body.supabase_url, body.supabase_anon_key)
        result = client.auth.sign_in_with_password({
            "email": body.email,
            "password": body.password,
        })

        session = result.session
        user = result.user

        if not session or not user:
            raise HTTPException(401, "Authentication failed")

        return {
            "user_id": user.id,
            "email": user.email,
            "access_token": session.access_token,
            "refresh_token": session.refresh_token,
            "expires_at": session.expires_at,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Login failed: {e}")
        raise HTTPException(401, f"Authentication failed: {str(e)}")


@router.post("/signup")
async def signup(body: SignupRequest):
    """Create a new Supabase Auth account."""
    try:
        client = create_supabase_client(body.supabase_url, body.supabase_anon_key)
        result = client.auth.sign_up({
            "email": body.email,
            "password": body.password,
        })

        session = result.session
        user = result.user

        if not user:
            raise HTTPException(400, "Signup failed")

        response = {
            "user_id": user.id,
            "email": user.email,
        }

        if session:
            response.update({
                "access_token": session.access_token,
                "refresh_token": session.refresh_token,
                "expires_at": session.expires_at,
            })

        return response
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Signup failed: {e}")
        raise HTTPException(400, f"Signup failed: {str(e)}")


@router.post("/refresh")
async def refresh_token(body: RefreshRequest):
    """Refresh an expired access token."""
    try:
        # Use stored settings if URL/key not provided
        from services.database_service import get_db

        url = body.supabase_url
        key = body.supabase_anon_key

        if not url or not key:
            db = get_db()
            settings = await db.get_or_create_settings()
            url = url or settings.get("supabase_url", "")
            key = key or settings.get("supabase_anon_key", "")

        if not url or not key:
            raise HTTPException(400, "Supabase URL and key required")

        client = create_supabase_client(url, key)
        result = client.auth.refresh_session(body.refresh_token)

        session = result.session
        if not session:
            raise HTTPException(401, "Token refresh failed")

        return {
            "access_token": session.access_token,
            "refresh_token": session.refresh_token,
            "expires_at": session.expires_at,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.warning(f"Token refresh failed: {e}")
        raise HTTPException(401, f"Token refresh failed: {str(e)}")


@router.post("/logout")
async def logout():
    """Clear the current auth session."""
    # Auth state is managed client-side; backend just acknowledges
    return {"status": "logged_out"}
