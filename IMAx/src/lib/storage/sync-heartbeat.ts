export const SYNC_HEARTBEAT_KEY = "imax_sync_heartbeat";
export const SYNC_HEARTBEAT_EVENT = "imax-sync-heartbeat";

type SyncHeartbeatPayload = {
  at: string;
  reason: string;
};

export const publishSyncHeartbeat = (reason: string) => {
  const payload: SyncHeartbeatPayload = {
    at: new Date().toISOString(),
    reason,
  };

  try {
    localStorage.setItem(SYNC_HEARTBEAT_KEY, JSON.stringify(payload));
  } catch {
    // Ignore localStorage failures in restricted environments.
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(SYNC_HEARTBEAT_EVENT, { detail: payload }));
  }
};
