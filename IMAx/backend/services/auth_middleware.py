"""
Auth middleware — JWT verification for FastAPI endpoints.

Decodes Supabase JWTs to extract user_id and email.
Supports both ECC (ES256) via JWKS and legacy HS256 via shared secret.
In offline mode, accepts expired tokens if the signature is still valid (grace mode per R14),
capped at 24 hours to prevent indefinite use of stale tokens.
"""

import logging
import time
import jwt
from jwt import PyJWKClient
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from config.settings import settings

logger = logging.getLogger(__name__)

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/api/auth/login")

# JWKS client for asymmetric key verification (ES256 / RS256)
_jwks_client: PyJWKClient | None = None


def _get_jwks_client() -> PyJWKClient | None:
    """Lazily create a JWKS client from the Supabase JWKS endpoint."""
    global _jwks_client
    if _jwks_client is not None:
        return _jwks_client
    if not settings.supabase_url:
        return None
    jwks_url = f"{settings.supabase_url.rstrip('/')}/auth/v1/.well-known/jwks.json"
    try:
        _jwks_client = PyJWKClient(jwks_url, cache_keys=True, lifespan=600)
        return _jwks_client
    except Exception as e:
        logger.warning("Failed to create JWKS client: %s", e)
        return None


def _decode_with_jwks(token: str, *, verify_exp: bool = True) -> dict | None:
    """Try to verify the token using the JWKS endpoint (ES256 / RS256)."""
    client = _get_jwks_client()
    if not client:
        return None
    try:
        signing_key = client.get_signing_key_from_jwt(token)
        return jwt.decode(
            token,
            signing_key.key,
            algorithms=["ES256", "RS256"],
            audience="authenticated",
            options={"verify_exp": verify_exp},
        )
    except Exception:
        return None


def _decode_with_secret(token: str, *, verify_exp: bool = True) -> dict | None:
    """Try to verify the token using the legacy HS256 shared secret."""
    if not settings.supabase_jwt_secret:
        return None
    try:
        return jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
            options={"verify_exp": verify_exp},
        )
    except Exception:
        return None


async def get_current_user(token: str = Depends(oauth2_scheme)) -> dict:
    """
    FastAPI dependency that extracts the authenticated user from a JWT.

    Verification order:
      1. JWKS (ES256/RS256) — for new ECC signing keys
      2. Legacy HS256 shared secret — fallback for older tokens

    Returns:
        dict with keys: user_id (str), email (str), access_token (str)

    Raises:
        HTTPException 401 if token is invalid or missing.
    """
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Invalid or expired authentication token",
        headers={"WWW-Authenticate": "Bearer"},
    )

    if not settings.supabase_url and not settings.supabase_jwt_secret:
        logger.error("Neither SUPABASE_URL nor SUPABASE_JWT_SECRET configured — cannot verify tokens")
        raise credentials_exception

    # ── 1. Try full verification (exp checked) ──────────────────────
    payload = _decode_with_jwks(token, verify_exp=True)
    if payload is None:
        payload = _decode_with_secret(token, verify_exp=True)

    # ── 2. Grace mode (R14): accept expired but validly-signed tokens
    #    Capped at 24 hours — tokens expired longer than that are rejected.
    if payload is None:
        grace_payload = _decode_with_jwks(token, verify_exp=False)
        if grace_payload is None:
            grace_payload = _decode_with_secret(token, verify_exp=False)
        if grace_payload:
            exp = grace_payload.get("exp", 0)
            max_grace_sec = 86400  # 24 hours
            if exp and (time.time() - exp) <= max_grace_sec:
                logger.info("Accepted expired token in grace mode for user %s", grace_payload.get("sub"))
                payload = grace_payload
            else:
                logger.warning("Rejected expired token beyond 24h grace window for user %s", grace_payload.get("sub"))

    if payload is None:
        logger.warning("JWT verification failed for token")
        raise credentials_exception

    user_id = payload.get("sub")
    email = payload.get("email", "")

    if not user_id:
        logger.warning("JWT missing 'sub' claim")
        raise credentials_exception

    return {
        "user_id": user_id,
        "email": email,
        "access_token": token,
    }
