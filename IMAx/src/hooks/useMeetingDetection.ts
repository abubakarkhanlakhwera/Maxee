/**
 * useMeetingDetection — Detects active meetings on popular platforms.
 *
 * In Tauri mode: Polls running processes for known meeting app signatures.
 * In browser mode: Only detects browser-tab based meetings (Google Meet, etc.)
 * via the backend endpoint.
 *
 * Supported platforms:
 *   - Zoom
 *   - Google Meet
 *   - Microsoft Teams
 *   - Slack (Huddle)
 *   - Discord
 *   - WebEx
 *   - Skype
 */

import { useCallback, useEffect, useRef, useState } from "react";

const POLL_INTERVAL_MS = 5_000; // Check every 5 seconds
const MEETING_STORAGE_KEY = "imax_meeting_detection";

export interface DetectedMeeting {
  platform: MeetingPlatform;
  detectedAt: string;
  isActive: boolean;
}

export type MeetingPlatform =
  | "zoom"
  | "google-meet"
  | "microsoft-teams"
  | "slack"
  | "discord"
  | "webex"
  | "skype"
  | "unknown";

interface MeetingDetectionState {
  /** Whether auto-detection is enabled */
  enabled: boolean;
  /** Currently detected active meeting (if any) */
  activeMeeting: DetectedMeeting | null;
  /** History of detected meetings this session */
  meetingHistory: DetectedMeeting[];
  /** Whether we're currently checking */
  isChecking: boolean;
  /** Toggle auto-detection on/off */
  setEnabled: (enabled: boolean) => void;
  /** Manually trigger a check */
  checkNow: () => Promise<void>;
  /** Clear meeting history */
  clearHistory: () => void;
}

const PLATFORM_LABELS: Record<MeetingPlatform, string> = {
  zoom: "Zoom",
  "google-meet": "Google Meet",
  "microsoft-teams": "Microsoft Teams",
  slack: "Slack Huddle",
  discord: "Discord",
  webex: "WebEx",
  skype: "Skype",
  unknown: "Unknown Meeting",
};

export const getMeetingLabel = (platform: MeetingPlatform) =>
  PLATFORM_LABELS[platform];

/**
 * Detect meetings by checking the backend endpoint (which checks running processes).
 */
async function detectMeetingFromBackend(): Promise<DetectedMeeting | null> {
  try {
    const res = await fetch("http://localhost:23816/api/meetings/detect", {
      method: "GET",
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (data.active && data.platform) {
      return {
        platform: data.platform as MeetingPlatform,
        detectedAt: new Date().toISOString(),
        isActive: true,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export const useMeetingDetection = (): MeetingDetectionState => {
  const [enabled, setEnabledState] = useState(() => {
    try {
      const stored = localStorage.getItem(MEETING_STORAGE_KEY);
      return stored ? JSON.parse(stored).enabled !== false : true;
    } catch {
      return true;
    }
  });
  const [activeMeeting, setActiveMeeting] = useState<DetectedMeeting | null>(
    null
  );
  const [meetingHistory, setMeetingHistory] = useState<DetectedMeeting[]>([]);
  const [isChecking, setIsChecking] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const setEnabled = useCallback((value: boolean) => {
    setEnabledState(value);
    try {
      localStorage.setItem(
        MEETING_STORAGE_KEY,
        JSON.stringify({ enabled: value })
      );
    } catch {}
  }, []);

  const checkNow = useCallback(async () => {
    setIsChecking(true);
    try {
      const meeting = await detectMeetingFromBackend();
      if (meeting) {
        setActiveMeeting((prev) => {
          // Only update if platform changed
          if (prev?.platform !== meeting.platform) {
            setMeetingHistory((hist) => [meeting, ...hist].slice(0, 50));
            return meeting;
          }
          return prev;
        });
      } else {
        setActiveMeeting(null);
      }
    } finally {
      setIsChecking(false);
    }
  }, []);

  // Poll when enabled
  useEffect(() => {
    if (!enabled) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    // Initial check
    checkNow();

    intervalRef.current = setInterval(checkNow, POLL_INTERVAL_MS);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [enabled, checkNow]);

  const clearHistory = useCallback(() => {
    setMeetingHistory([]);
    setActiveMeeting(null);
  }, []);

  return {
    enabled,
    activeMeeting,
    meetingHistory,
    isChecking,
    setEnabled,
    checkNow,
    clearHistory,
  };
};
