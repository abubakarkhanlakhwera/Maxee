"""Encryption utilities for API keys."""

from cryptography.fernet import Fernet
from typing import Optional
from config.settings import settings


_fernet: Optional[Fernet] = None


def _get_fernet() -> Fernet:
    """Get Fernet cipher from settings."""
    global _fernet
    if _fernet is not None:
        return _fernet

    key = (settings.encryption_key or "").strip()
    if not key:
        raise RuntimeError("ENCRYPTION_KEY is required for API key encryption")

    try:
        _fernet = Fernet(key.encode())
    except Exception as exc:
        raise RuntimeError("Invalid ENCRYPTION_KEY format; expected Fernet key") from exc

    return _fernet


def encrypt_api_key(key: str) -> str:
    """Encrypt an API key."""
    return _get_fernet().encrypt(key.encode()).decode()


def decrypt_api_key(encrypted: str) -> str:
    """Decrypt an API key."""
    return _get_fernet().decrypt(encrypted.encode()).decode()
