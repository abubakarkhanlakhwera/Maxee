/**
 * Sync and Auth types for maxee hybrid offline-first storage.
 */

/** Sync status for any entity stored locally */
export type SyncStatus = 'local_only' | 'synced' | 'pending';

/** Current state of the sync engine */
export interface SyncState {
  enabled: boolean;
  lastSyncAt: string | null;
  queueDepth: number;
  pendingTables: Record<string, number>;
  nextSyncAt: string | null;
}

/** Supabase Auth session */
export interface AuthSession {
  userId: string;
  email: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: string;
  avatarUrl?: string;
  fullName?: string;
}

/** User-configurable sync settings */
export interface SyncSettings {
  supabaseUrl: string;
  supabaseAnonKey: string;
  supabaseSyncEnabled: boolean;
  supabaseSyncIntervalSec: number;
}

/** Result of a sync test connection */
export interface SyncTestResult {
  connected: boolean;
  projectRef?: string;
  tablesFound?: number;
  error?: string;
}

/** Result of a manual sync trigger */
export interface SyncTriggerResult {
  pushed: number;
  pulled: number;
  conflicts: number;
  reconciled_deletes: number;
  errors: string[];
  duration_ms: number;
}

/** Health check response from backend */
export interface HealthStatus {
  status: string;
  sqlite: {
    connected: boolean;
    path: string;
    sizeBytes: number;
  };
  supabase: {
    configured: boolean;
    connected: boolean;
    url?: string;
  };
  sync: {
    queueDepth: number;
    lastSyncAt: string | null;
    enabled: boolean;
  };
}
