"""Encryption utilities for API keys."""

from cryptography.fernet import Fernet
from config.settings import settings


def _get_fernet() -> Fernet:
    """Get Fernet cipher from settings."""
    if not settings.encryption_key:
        # If no key is set, generate one (for development)
        return Fernet(Fernet.generate_key())
    return Fernet(settings.encryption_key.encode())


def encrypt_api_key(key: str) -> str:
    """Encrypt an API key."""
    return _get_fernet().encrypt(key.encode()).decode()


def decrypt_api_key(encrypted: str) -> str:
    """Decrypt an API key."""
    return _get_fernet().decrypt(encrypted.encode()).decode()
