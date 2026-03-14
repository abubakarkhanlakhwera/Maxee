"""
Structured JSON logging service — RotatingFileHandler with 10 MB max, 5 file retention.

Log entries are JSON objects: {"level", "timestamp", "module", "message"}.
Log file: imax.log in the same directory as the SQLite database.
"""

import json
import logging
import os
from datetime import datetime, timezone
from logging.handlers import RotatingFileHandler

from config.settings import settings


class JSONFormatter(logging.Formatter):
    """Formats log records as single-line JSON objects."""

    def format(self, record: logging.LogRecord) -> str:
        log_entry = {
            "level": record.levelname,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "module": record.name,
            "message": record.getMessage(),
        }
        if record.exc_info and record.exc_info[0] is not None:
            log_entry["exception"] = self.formatException(record.exc_info)
        return json.dumps(log_entry, ensure_ascii=False)


def setup_logging() -> None:
    """
    Configure the root logger with:
      - A RotatingFileHandler writing JSON to imax.log (10 MB max, 5 backups)
      - A StreamHandler for console output in human-readable format

    Call once at application startup (FastAPI lifespan).
    """
    # Determine log file path — same directory as the SQLite database
    db_dir = os.path.dirname(os.path.abspath(settings.sqlite_path))
    log_path = os.path.join(db_dir, "imax.log")

    root_logger = logging.getLogger()
    root_logger.setLevel(logging.INFO)

    # Remove any existing handlers to avoid duplicate output
    root_logger.handlers.clear()

    # File handler — structured JSON, rotating.
    # In serverless/read-only environments this can fail, so degrade gracefully.
    file_logging_enabled = False
    try:
        os.makedirs(db_dir, exist_ok=True)
        file_handler = RotatingFileHandler(
            log_path,
            maxBytes=10 * 1024 * 1024,  # 10 MB
            backupCount=5,
            encoding="utf-8",
        )
        file_handler.setLevel(logging.INFO)
        file_handler.setFormatter(JSONFormatter())
        root_logger.addHandler(file_handler)
        file_logging_enabled = True
    except Exception:
        file_logging_enabled = False

    # Console handler — human-readable format for development
    console_handler = logging.StreamHandler()
    console_handler.setLevel(logging.INFO)
    console_handler.setFormatter(
        logging.Formatter("%(asctime)s [%(levelname)s] %(name)s: %(message)s")
    )
    root_logger.addHandler(console_handler)

    if file_logging_enabled:
        logging.getLogger(__name__).info("Structured logging initialized — log file: %s", log_path)
    else:
        logging.getLogger(__name__).info("Structured logging initialized — console-only mode")
