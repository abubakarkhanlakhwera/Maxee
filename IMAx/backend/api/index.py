"""Vercel Python entrypoint for the FastAPI app."""

from pathlib import Path
import sys

# Ensure backend root is importable when running in Vercel serverless runtime.
_BACKEND_ROOT = Path(__file__).resolve().parent.parent
if str(_BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(_BACKEND_ROOT))

from main import app  # noqa: E402
