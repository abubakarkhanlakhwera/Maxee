import { useCallback, useEffect, useRef, useState } from "react";
import {
  testSyncConnection,
  triggerSync,
  getSyncStatus,
  startSync,
  stopSync,
} from "@/lib/api";
import type { SyncState, SyncTestResult, SyncTriggerResult } from "@/types/sync";

const DEFAULT_POLL_INTERVAL = 10_000; // 10s status poll

export const useSync = (pollInterval = DEFAULT_POLL_INTERVAL) => {
  const [syncState, setSyncState] = useState<SyncState>({
    enabled: false,
    lastSyncAt: null,
    queueDepth: 0,
    pendingTables: {},
    nextSyncAt: null,
  });
  const [syncing, setSyncing] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<SyncTestResult | null>(null);
  const [lastTriggerResult, setLastTriggerResult] =
    useState<SyncTriggerResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const autoStarted = useRef(false);

  // Fetch sync status
  const fetchStatus = useCallback(async () => {
    try {
      const status = await getSyncStatus();
      setSyncState(status);
      return status;
    } catch {
      // Silently fail — backend may be unreachable
      return null;
    }
  }, []);

  // Auto-start sync (called once after mount when auth is available)
  const autoStart = useCallback(async () => {
    if (autoStarted.current) return;
    autoStarted.current = true;
    try {
      await startSync();
      await fetchStatus();
    } catch {
      // Sync may already be running or backend unreachable — OK
    }
  }, [fetchStatus]);

  // Stop sync (called on logout)
  const stop = useCallback(async () => {
    try {
      await stopSync();
      autoStarted.current = false;
      await fetchStatus();
    } catch {
      // Silently fail
    }
  }, [fetchStatus]);

  // Poll sync status when enabled
  useEffect(() => {
    fetchStatus();

    if (syncState.enabled && pollInterval > 0) {
      pollRef.current = setInterval(fetchStatus, pollInterval);
    }

    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, [syncState.enabled, pollInterval, fetchStatus]);

  // Test connection to Supabase
  const testConnection = useCallback(
    async (supabaseUrl: string, supabaseAnonKey: string) => {
      setTesting(true);
      setError(null);
      setTestResult(null);
      try {
        const result = await testSyncConnection(supabaseUrl, supabaseAnonKey);
        setTestResult(result);
        return result;
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Connection test failed";
        setError(msg);
        setTestResult({ connected: false, error: msg });
        return { connected: false, error: msg } as SyncTestResult;
      } finally {
        setTesting(false);
      }
    },
    [],
  );

  // Manually trigger a sync cycle
  const trigger = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      const result = await triggerSync();
      setLastTriggerResult(result);
      // Refresh status after sync
      await fetchStatus();
      return result;
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Sync failed";
      setError(msg);
      throw e;
    } finally {
      setSyncing(false);
    }
  }, [fetchStatus]);

  return {
    // State
    syncState,
    syncing,
    testing,
    testResult,
    lastTriggerResult,
    error,

    // Actions
    testConnection,
    trigger,
    autoStart,
    stop,
    refreshStatus: fetchStatus,
    clearError: () => setError(null),
    clearTestResult: () => setTestResult(null),
  };
};
