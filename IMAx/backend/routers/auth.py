"""Auth router — Supabase Auth (email/password + Google OAuth)."""

import logging
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from config.settings import settings
from services.supabase_service import create_supabase_client

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])


def _get_client():
    """Return a Supabase client using server-side env credentials."""
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(500, "Supabase URL/key not configured on the server.")
    return create_supabase_client(settings.supabase_url, settings.supabase_anon_key)


# ── Request / response models ──────────────────────────────────────────

class LoginRequest(BaseModel):
    email: str
    password: str


class SignupRequest(BaseModel):
    email: str
    password: str


class RefreshRequest(BaseModel):
    refresh_token: str


class GoogleOAuthRequest(BaseModel):
    redirect_to: str = "http://localhost:1420/auth/callback"


# ── Endpoints ───────────────────────────────────────────────────────────

@router.post("/login")
async def login(body: LoginRequest):
    """Email + password sign-in."""
    try:
        client = _get_client()
        result = client.auth.sign_in_with_password({
            "email": body.email,
            "password": body.password,
        })
        session = result.session
        user = result.user
        if not session or not user:
            raise HTTPException(401, "Authentication failed")
        return {
            "userId": user.id,
            "email": user.email,
            "accessToken": session.access_token,
            "refreshToken": session.refresh_token,
            "expiresAt": session.expires_at,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Login failed: %s", e)
        raise HTTPException(401, f"Authentication failed: {e}")


@router.post("/signup")
async def signup(body: SignupRequest):
    """Email + password sign-up."""
    try:
        client = _get_client()
        result = client.auth.sign_up({
            "email": body.email,
            "password": body.password,
        })
        user = result.user
        session = result.session
        if not user:
            raise HTTPException(400, "Signup failed")
        resp: dict = {"userId": user.id, "email": user.email}
        if session:
            resp.update({
                "accessToken": session.access_token,
                "refreshToken": session.refresh_token,
                "expiresAt": session.expires_at,
            })
        return resp
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Signup failed: %s", e)
        raise HTTPException(400, f"Signup failed: {e}")


@router.post("/google")
async def google_oauth(body: GoogleOAuthRequest):
    """Get the Google OAuth redirect URL from Supabase."""
    try:
        client = _get_client()
        result = client.auth.sign_in_with_oauth({
            "provider": "google",
            "options": {"redirect_to": body.redirect_to},
        })
        return {"url": result.url}
    except Exception as e:
        logger.warning("Google OAuth init failed: %s", e)
        raise HTTPException(500, f"Google OAuth failed: {e}")


@router.post("/refresh")
async def refresh_token(body: RefreshRequest):
    """Refresh an expired access token."""
    try:
        client = _get_client()
        result = client.auth.refresh_session(body.refresh_token)
        session = result.session
        if not session:
            raise HTTPException(401, "Token refresh failed")
        return {
            "accessToken": session.access_token,
            "refreshToken": session.refresh_token,
            "expiresAt": session.expires_at,
        }
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Token refresh failed: %s", e)
        raise HTTPException(401, f"Token refresh failed: {e}")


@router.post("/logout")
async def logout():
    """Clear the current auth session (server-side is stateless)."""
    return {"status": "logged_out"}
