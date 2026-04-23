/**
 * SyncManager — Invisible component that automatically manages sync lifecycle.
 * Mount this inside authenticated routes to auto-start sync when online.
 * Sync stops when the component unmounts (logout/auth lost).
 *
 * Retries sync start on failure with exponential backoff (up to 3 retries).
 */

import { useEffect, useRef } from "react";
import { api, getSyncStatus, startSync, stopSync } from "@/lib/api";
import { publishSyncHeartbeat } from "@/lib/storage/sync-heartbeat";

const MAX_RETRIES = 3;
const BASE_DELAY_MS = 3000;

export const SyncManager = () => {
  const retryCount = useRef(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastSyncAtRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    const pollStatus = async () => {
      if (cancelled || !api.hasAuthSession()) return;
      try {
        const status = await getSyncStatus();
        const nextSyncAt = status.lastSyncAt || null;
        if (nextSyncAt && nextSyncAt !== lastSyncAtRef.current) {
          lastSyncAtRef.current = nextSyncAt;
          publishSyncHeartbeat("sync-complete");
        }
      } catch {
        // Ignore transient status fetch failures.
      }
    };

    const startPolling = () => {
      if (pollTimerRef.current) return;
      pollTimerRef.current = setInterval(() => {
        void pollStatus();
      }, 12000);
    };

    const start = async () => {
      if (cancelled) return;
      // Skip sync when not authenticated — avoids 401 spam before login
      if (!api.hasAuthSession()) return;
      try {
        await startSync();
        publishSyncHeartbeat("sync-started");
        await pollStatus();
        startPolling();
        retryCount.current = 0; // Reset on success
        console.log("[SyncManager] Sync started successfully");
      } catch (err) {
        // Retry with exponential backoff
        if (!cancelled && retryCount.current < MAX_RETRIES) {
          retryCount.current += 1;
          const delay = BASE_DELAY_MS * Math.pow(2, retryCount.current - 1);
          console.warn(
            `[SyncManager] Sync start failed (attempt ${retryCount.current}/${MAX_RETRIES}), retrying in ${delay}ms`,
            err
          );
          retryTimerRef.current = setTimeout(start, delay);
        } else if (!cancelled) {
          console.warn(
            "[SyncManager] Sync start failed after max retries. Data will be saved locally and synced when service becomes available."
          );
        }
      }
    };

    // Start sync (runs once on mount = user is authenticated)
    if (navigator.onLine) {
      start();
    }

    // Re-start sync when connectivity returns
    const handleOnline = () => {
      if (!cancelled) {
        retryCount.current = 0;
        start();
      }
    };

    window.addEventListener("online", handleOnline);

    return () => {
      cancelled = true;
      window.removeEventListener("online", handleOnline);
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
      if (pollTimerRef.current) {
        clearInterval(pollTimerRef.current);
      }
      // Stop sync on unmount (user logged out or auth lost)
      stopSync().catch(() => {});
    };
  }, []);

  return null; // Render nothing — this is a side-effect-only component
};
