"""Auth router — Supabase Auth (email/password + Google OAuth)."""

import logging
import json
import re
import secrets
import time
from urllib.parse import urlencode, urlsplit, urlunsplit, parse_qsl, parse_qs, unquote
from datetime import datetime, timezone
import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import HTMLResponse
from pydantic import BaseModel
from config.settings import settings
from services.supabase_service import create_supabase_client

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Temporary in-memory store for pending OAuth sessions
# Key: state token, Value: {"session": dict|None, "code_verifier": str, "created_at": float}
_pending_oauth: dict[str, dict] = {}

# OAuth session TTL: 10 minutes (entries older than this are purged)
_OAUTH_TTL_SEC = 600


def _resolve_backend_base_url(request: Request) -> str:
    """Resolve public backend base URL for OAuth callbacks."""
    if settings.backend_public_url:
        return settings.backend_public_url.rstrip("/")

    forwarded_proto = request.headers.get("x-forwarded-proto")
    forwarded_host = request.headers.get("x-forwarded-host")
    host = forwarded_host or request.headers.get("host")
    scheme = forwarded_proto or request.url.scheme or "http"
    if host:
        return f"{scheme}://{host}".rstrip("/")

    return f"http://localhost:{settings.port}"


def _append_query_param(url: str, key: str, value: str) -> str:
    """Append or replace a query param in a URL."""
    parts = urlsplit(url)
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    query[key] = value
    return urlunsplit((parts.scheme, parts.netloc, parts.path, urlencode(query), parts.fragment))


def _cleanup_stale_oauth() -> None:
    """Remove OAuth entries older than _OAUTH_TTL_SEC."""
    now = time.time()
    stale = [k for k, v in _pending_oauth.items() if now - v.get("created_at", 0) > _OAUTH_TTL_SEC]
    for k in stale:
        _pending_oauth.pop(k, None)
    if stale:
        logger.debug("Cleaned up %d stale OAuth sessions", len(stale))


def _validate_password(password: str) -> str | None:
    """Validate password strength. Returns error message or None if valid."""
    if len(password) < 8:
        return "Password must be at least 8 characters."
    if not re.search(r"[A-Z]", password):
        return "Password must contain at least one uppercase letter."
    if not re.search(r"[a-z]", password):
        return "Password must contain at least one lowercase letter."
    if not re.search(r"\d", password):
        return "Password must contain at least one number."
    return None


def _get_client():
    """Return a Supabase client using server-side env credentials."""
    if not settings.supabase_url or not settings.supabase_anon_key:
        raise HTTPException(500, "Supabase URL/key not configured on the server.")
    return create_supabase_client(settings.supabase_url, settings.supabase_anon_key)


def _to_iso_datetime(value) -> str:
    """Normalize Supabase expires_at values to ISO-8601 strings."""
    if isinstance(value, (int, float)):
        return datetime.fromtimestamp(value, tz=timezone.utc).isoformat()
    if isinstance(value, str):
        return value
    return ""


def _expires_from_token_data(token_data: dict) -> str:
    """Normalize token payload expiration fields to ISO-8601."""
    expires_at = token_data.get("expires_at")
    if expires_at is not None:
        return _to_iso_datetime(expires_at)

    expires_in = token_data.get("expires_in")
    if isinstance(expires_in, (int, float)):
        return datetime.fromtimestamp(time.time() + expires_in, tz=timezone.utc).isoformat()

    return ""


def _auth_response(user, session) -> dict:
    """Create a stable auth payload for the frontend."""
    meta = (getattr(user, "user_metadata", {}) or {}) if user else {}
    return {
        "userId": user.id if user else "",
        "email": getattr(user, "email", "") if user else "",
        "accessToken": session.access_token if session else "",
        "refreshToken": session.refresh_token if session else "",
        "expiresAt": _to_iso_datetime(getattr(session, "expires_at", "")),
        "avatarUrl": meta.get("avatar_url") or meta.get("picture") or "",
        "fullName": meta.get("full_name") or meta.get("name") or "",
    }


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


class GoogleOAuthStartRequest(BaseModel):
    flow_id: str
    redirect_to: str | None = None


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
        return _auth_response(user, session)
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Login failed: %s", e)
        raise HTTPException(401, f"Authentication failed: {e}")


@router.post("/signup")
async def signup(body: SignupRequest):
    """Email + password sign-up."""
    # Validate password strength
    pwd_error = _validate_password(body.password)
    if pwd_error:
        raise HTTPException(400, pwd_error)

    try:
        client = _get_client()
        signup_payload = {
            "email": body.email,
            "password": body.password,
        }
        if settings.auth_email_redirect_to:
            signup_payload["options"] = {
                "email_redirect_to": settings.auth_email_redirect_to,
            }

        result = client.auth.sign_up(signup_payload)
        user = result.user
        session = result.session
        if not user:
            raise HTTPException(400, "Signup failed")

        # Check if email confirmation is required (no session means unconfirmed)
        email_confirmed = session is not None

        meta = getattr(user, "user_metadata", {}) or {}
        resp: dict = {
            "userId": user.id,
            "email": user.email,
            "avatarUrl": meta.get("avatar_url") or meta.get("picture") or "",
            "fullName": meta.get("full_name") or meta.get("name") or "",
            "emailConfirmed": email_confirmed,
        }
        if session:
            resp.update({
                "accessToken": session.access_token,
                "refreshToken": session.refresh_token,
                "expiresAt": _to_iso_datetime(session.expires_at),
            })
        else:
            resp["message"] = "Please check your email to confirm your account before signing in."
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


@router.post("/google/start")
async def google_oauth_start(body: GoogleOAuthStartRequest):
    """Start Google OAuth for desktop (Tauri) apps — RFC 8252 native-app flow.

    Uses `imax://auth/callback` as the redirect URI so the OS opens the Tauri
    app directly after authentication (no server-side session state needed).
    Returns the OAuth URL and the PKCE code_verifier; the frontend exchanges
    the auth code via POST /google/exchange after receiving the deep link.
    """
    flow_id = (body.flow_id or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9_-]{16,128}", flow_id):
        raise HTTPException(400, "Invalid OAuth flow_id")

    try:
        client = _get_client()
        redirect_base = (body.redirect_to or settings.auth_google_desktop_redirect_uri or "").strip()
        if not redirect_base.startswith("imax://auth/callback"):
            raise HTTPException(400, "Invalid desktop redirect URL")

        redirect_to = _append_query_param(redirect_base, "flow", flow_id)
        result = client.auth.sign_in_with_oauth({
            "provider": "google",
            "options": {"redirect_to": redirect_to},
        })

        # Fail fast if Supabase did not honor redirect_to. Otherwise users can
        # be sent to SITE_URL (commonly http://localhost:3000) with ?code=...
        # which breaks desktop deep-link auth completion.
        oauth_url = result.url or ""
        try:
            parsed = urlsplit(oauth_url)
            query = parse_qs(parsed.query)
            returned_redirect = query.get("redirect_to", [""])[0]
            returned_redirect = unquote(returned_redirect)
            if not returned_redirect or returned_redirect != redirect_to:
                raise HTTPException(
                    400,
                    (
                        "Desktop OAuth redirect is not allow-listed in Supabase. "
                        "Add this exact URL in Supabase Auth > URL Configuration > Redirect URLs: "
                        f"{redirect_to}"
                    ),
                )
        except HTTPException:
            raise
        except Exception:
            # If we cannot parse the provider URL, keep current behavior.
            pass

        # Capture the PKCE code_verifier the SDK stored during sign_in_with_oauth
        storage_key = client.auth._storage_key
        code_verifier = client.auth._storage.get_item(f"{storage_key}-code-verifier") or ""

        return {"url": result.url, "codeVerifier": code_verifier, "flowId": flow_id}
    except Exception as e:
        logger.warning("Google OAuth desktop start failed: %s", e)
        raise HTTPException(500, f"Google OAuth failed: {e}")


class ExchangeCodeRequest(BaseModel):
    code: str
    code_verifier: str


@router.post("/google/exchange")
async def google_oauth_exchange(body: ExchangeCodeRequest):
    """Exchange an OAuth authorization code for session tokens (PKCE, RFC 8252).

    Called by the Tauri app immediately after receiving the imax://auth/callback
    deep link. Stateless — no server-side session required.
    """
    if not body.code or not body.code_verifier:
        raise HTTPException(400, "code and code_verifier are required")
    try:
        token_url = f"{settings.supabase_url}/auth/v1/token?grant_type=pkce"
        async with httpx.AsyncClient() as http:
            resp = await http.post(
                token_url,
                json={"auth_code": body.code, "code_verifier": body.code_verifier},
                headers={
                    "apikey": settings.supabase_anon_key,
                    "Content-Type": "application/json",
                },
                timeout=15.0,
            )
        if resp.status_code == 200:
            token_data = resp.json()
            user_data = token_data.get("user", {})
            meta = user_data.get("user_metadata", {}) or {}
            return {
                "userId": user_data.get("id", ""),
                "email": user_data.get("email", ""),
                "accessToken": token_data.get("access_token", ""),
                "refreshToken": token_data.get("refresh_token", ""),
                "expiresAt": _expires_from_token_data(token_data),
                "avatarUrl": meta.get("avatar_url") or meta.get("picture") or "",
                "fullName": meta.get("full_name") or meta.get("name") or "",
            }
        else:
            logger.warning("Token exchange failed: %s %s", resp.status_code, resp.text)
            raise HTTPException(400, f"Code exchange failed (status {resp.status_code})")
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Google OAuth exchange failed: %s", e)
        raise HTTPException(500, f"Code exchange failed: {e}")


@router.get("/google/callback", response_class=HTMLResponse)
async def google_oauth_callback(request: Request):
    """Handle the Google OAuth callback from Supabase.

    Supabase redirects here after Google auth with an access_token
    in the URL fragment (implicit) or code in query params (PKCE).
    """
    state = request.query_params.get("state", "")
    code = request.query_params.get("code", "")
    error = request.query_params.get("error_description") or request.query_params.get("error", "")

    if error:
        html = f"""<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:60px">
            <h2 style="color:#c00">Authentication Failed</h2>
            <p>{error}</p>
            <p>You can close this tab and try again in the app.</p>
        </body></html>"""
        return HTMLResponse(html)

    if code:
        # Exchange the auth code for a session using Supabase's REST API directly.
        # We use the code_verifier captured during /google/start.
        code_verifier = ""
        if state and state in _pending_oauth:
            code_verifier = _pending_oauth[state].get("code_verifier", "")

        try:
            token_url = f"{settings.supabase_url}/auth/v1/token?grant_type=pkce"
            async with httpx.AsyncClient() as http:
                resp = await http.post(
                    token_url,
                    json={
                        "auth_code": code,
                        "code_verifier": code_verifier,
                    },
                    headers={
                        "apikey": settings.supabase_anon_key,
                        "Content-Type": "application/json",
                    },
                )

            if resp.status_code == 200:
                token_data = resp.json()
                access_token = token_data.get("access_token", "")
                refresh_token = token_data.get("refresh_token", "")
                user_data = token_data.get("user", {})
                meta = user_data.get("user_metadata", {}) or {}

                session_data = {
                    "userId": user_data.get("id", ""),
                    "email": user_data.get("email", ""),
                    "accessToken": access_token,
                    "refreshToken": refresh_token,
                    "expiresAt": token_data.get("expires_at", 0),
                    "avatarUrl": meta.get("avatar_url") or meta.get("picture") or "",
                    "fullName": meta.get("full_name") or meta.get("name") or "",
                }
                # Store for polling
                if state and state in _pending_oauth:
                    _pending_oauth[state]["session"] = session_data

                html = f"""<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:60px">
                    <h2 style="color:#16a34a">\u2713 Signed in successfully!</h2>
                    <p>You can close this tab and return to maxee.</p>
                    <script>setTimeout(function(){{ window.close(); }}, 2000);</script>
                </body></html>"""
                return HTMLResponse(html)
            else:
                logger.warning("Token exchange failed: %s %s", resp.status_code, resp.text)
        except Exception as e:
            logger.warning("OAuth code exchange failed: %s", e)

    # Fallback: return HTML that extracts tokens from hash fragment (implicit flow)
    html = f"""<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:60px">
        <h2>Completing sign-in...</h2>
        <p id="msg">Processing authentication...</p>
        <script>
        (function() {{
            var hash = window.location.hash.substring(1);
            var params = new URLSearchParams(hash);
            var accessToken = params.get('access_token');
            var refreshToken = params.get('refresh_token');
            if (accessToken && refreshToken) {{
                fetch('/api/auth/google/complete', {{
                    method: 'POST',
                    headers: {{ 'Content-Type': 'application/json' }},
                    body: JSON.stringify({{ state: '{state}', access_token: accessToken, refresh_token: refreshToken }})
                }}).then(function() {{
                    document.getElementById('msg').innerHTML = '<span style="color:#16a34a">\u2713 Signed in! You can close this tab.</span>';
                    setTimeout(function() {{ window.close(); }}, 2000);
                }});
            }} else {{
                document.getElementById('msg').innerHTML = '<span style="color:#c00">Authentication failed. Please try again.</span>';
            }}
        }})();
        </script>
    </body></html>"""
    return HTMLResponse(html)


class OAuthCompleteRequest(BaseModel):
    state: str
    access_token: str
    refresh_token: str


@router.post("/google/complete")
async def google_oauth_complete(body: OAuthCompleteRequest):
    """Store implicit flow tokens for polling (called from callback HTML)."""
    if body.state not in _pending_oauth:
        raise HTTPException(400, "Invalid state token")

    try:
        # Decode the JWT to get user info
        import base64
        payload_b64 = body.access_token.split(".")[1]
        # Add padding
        payload_b64 += "=" * (4 - len(payload_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(payload_b64))

        _pending_oauth[body.state]["session"] = {
            "userId": payload.get("sub", ""),
            "email": payload.get("email", ""),
            "accessToken": body.access_token,
            "refreshToken": body.refresh_token,
            "expiresAt": payload.get("exp", 0),
        }
        return {"status": "ok"}
    except Exception as e:
        logger.warning("OAuth complete failed: %s", e)
        raise HTTPException(400, f"Failed to process tokens: {e}")


@router.get("/google/poll")
async def google_oauth_poll(state: str):
    """Poll for OAuth completion. Returns session data when ready."""
    if state not in _pending_oauth:
        raise HTTPException(404, "Unknown state token")

    entry = _pending_oauth.get(state, {})
    session = entry.get("session") if entry else None
    if session is None:
        return {"status": "pending"}

    # Clean up and return the session
    _pending_oauth.pop(state, None)
    return {"status": "complete", "session": session}


@router.post("/refresh")
async def refresh_token(body: RefreshRequest):
    """Refresh an expired access token."""
    try:
        client = _get_client()
        result = client.auth.refresh_session(body.refresh_token)
        session = result.session
        user = result.user
        if not session:
            raise HTTPException(401, "Token refresh failed")
        return _auth_response(user, session)
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Token refresh failed: %s", e)
        raise HTTPException(401, f"Token refresh failed: {e}")


class ForgotPasswordRequest(BaseModel):
    email: str


class ResetPasswordRequest(BaseModel):
    access_token: str
    new_password: str


@router.post("/forgot-password")
async def forgot_password(body: ForgotPasswordRequest):
    """Send a password reset email via Supabase."""
    try:
        client = _get_client()
        client.auth.reset_password_email(
            body.email,
            options={"redirect_to": "http://localhost:1420/auth/reset-password"},
        )
        # Always return success to prevent email enumeration
        return {"status": "ok", "message": "If that email is registered, a reset link has been sent."}
    except Exception as e:
        logger.warning("Forgot password failed: %s", e)
        # Still return success to prevent email enumeration
        return {"status": "ok", "message": "If that email is registered, a reset link has been sent."}


@router.post("/reset-password")
async def reset_password(body: ResetPasswordRequest):
    """Reset the user's password using a recovery access token."""
    pwd_error = _validate_password(body.new_password)
    if pwd_error:
        raise HTTPException(400, pwd_error)

    try:
        client = _get_client()
        # Set the session from the recovery token
        client.auth.set_session(body.access_token, "")
        result = client.auth.update_user({"password": body.new_password})
        if not result.user:
            raise HTTPException(400, "Password reset failed")
        return {"status": "ok", "message": "Password updated successfully."}
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Password reset failed: %s", e)
        raise HTTPException(400, f"Password reset failed: {e}")


@router.post("/logout")
async def logout(request: Request):
    """Revoke the current auth session server-side via Supabase."""
    try:
        # Extract the access token from Authorization header
        auth_header = request.headers.get("authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
            client = _get_client()
            client.auth.set_session(token, "")
            client.auth.sign_out()
    except Exception as e:
        # Log but don't fail — client still clears local session
        logger.debug("Server-side sign_out error (non-fatal): %s", e)
    return {"status": "logged_out"}
