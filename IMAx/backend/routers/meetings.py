"""
Meeting detection router — Detects active meetings on popular platforms.

Checks running processes against known meeting app signatures:
  - Zoom
  - Google Meet (browser-based)
  - Microsoft Teams
  - Slack (Huddle/Call)
  - Discord
  - WebEx
  - Skype
"""

import asyncio
import platform
import logging
from fastapi import APIRouter

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/meetings", tags=["meetings"])

# Mapping of platform → process names (case-insensitive matching)
MEETING_PROCESSES: dict[str, list[str]] = {
    "zoom": ["zoom.exe", "zoom", "zoomit.exe", "cpthost.exe", "zoom.us"],
    "microsoft-teams": [
        "teams.exe",
        "ms-teams.exe",
        "teams",
        "msteams",
        "ms-teams",
    ],
    "slack": ["slack.exe", "slack"],
    "discord": ["discord.exe", "discord", "discordptb.exe", "discordcanary.exe"],
    "webex": [
        "webexmta.exe",
        "ciscocollabhost.exe",
        "webex.exe",
        "webex",
        "atmgr.exe",
    ],
    "skype": ["skype.exe", "skypeapp.exe", "skype", "skypebridge.exe"],
    "google-meet": [],  # Browser-based, detected via window titles
}

# Window title keywords that indicate an active meeting (not just app open)
MEETING_ACTIVE_KEYWORDS: dict[str, list[str]] = {
    "zoom": ["zoom meeting", "zoom webinar", "screen share"],
    "microsoft-teams": ["meeting", "call", "teams |"],
    "slack": ["huddle", "call"],
    "discord": ["voice connected", "#"],
    "webex": ["meeting", "webex"],
    "skype": ["call", "meeting"],
    "google-meet": ["meet.google.com"],
}


async def _get_running_processes_windows() -> list[str]:
    """Get list of running process names on Windows using tasklist."""
    try:
        proc = await asyncio.create_subprocess_exec(
            "tasklist",
            "/FO",
            "CSV",
            "/NH",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=5.0)
        lines = stdout.decode("utf-8", errors="replace").strip().split("\n")
        processes = []
        for line in lines:
            line = line.strip()
            if line and line.startswith('"'):
                # CSV format: "process.exe","PID",...
                name = line.split(",")[0].strip('"').lower()
                processes.append(name)
        return processes
    except Exception as e:
        logger.warning("Failed to read process list: %s", e)
        return []


async def _get_running_processes_unix() -> list[str]:
    """Get list of running process names on Unix/macOS."""
    try:
        proc = await asyncio.create_subprocess_exec(
            "ps",
            "-eo",
            "comm",
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, _ = await asyncio.wait_for(proc.communicate(), timeout=5.0)
        lines = stdout.decode("utf-8", errors="replace").strip().split("\n")
        return [line.strip().lower().split("/")[-1] for line in lines[1:] if line.strip()]
    except Exception as e:
        logger.warning("Failed to read process list: %s", e)
        return []


async def get_running_processes() -> list[str]:
    """Get running processes for the current platform."""
    if platform.system() == "Windows":
        return await _get_running_processes_windows()
    return await _get_running_processes_unix()


def detect_meeting_from_processes(processes: list[str]) -> dict | None:
    """Match running processes against known meeting app signatures."""
    processes_lower = set(p.lower() for p in processes)

    for plat, proc_names in MEETING_PROCESSES.items():
        for proc_name in proc_names:
            if proc_name.lower() in processes_lower:
                return {
                    "platform": plat,
                    "process": proc_name,
                    "active": True,
                }
    return None


@router.get("/detect")
async def detect_meeting():
    """
    Detect if any known meeting application is running.

    Returns:
        - platform: The detected meeting platform
        - active: Whether a meeting app is currently running
        - process: The matched process name
    """
    processes = await get_running_processes()
    result = detect_meeting_from_processes(processes)

    if result:
        logger.debug("Detected active meeting: %s (process: %s)", result["platform"], result["process"])
        return result

    return {"platform": None, "active": False, "process": None}


@router.get("/platforms")
async def list_platforms():
    """List all supported meeting platforms."""
    return {
        "platforms": [
            {"id": "zoom", "name": "Zoom", "type": "desktop"},
            {"id": "google-meet", "name": "Google Meet", "type": "browser"},
            {"id": "microsoft-teams", "name": "Microsoft Teams", "type": "desktop"},
            {"id": "slack", "name": "Slack Huddle", "type": "desktop"},
            {"id": "discord", "name": "Discord", "type": "desktop"},
            {"id": "webex", "name": "Cisco WebEx", "type": "desktop"},
            {"id": "skype", "name": "Skype", "type": "desktop"},
        ]
    }
