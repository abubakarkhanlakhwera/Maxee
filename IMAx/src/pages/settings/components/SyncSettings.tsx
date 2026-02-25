import { Button, Header } from "@/components";
import { useSync } from "@/hooks";
import { useAuthContext } from "@/contexts";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle,
  XCircle,
  Loader2,
  Wifi,
  WifiOff,
} from "lucide-react";

export const SyncSettings = () => {
  const {
    syncState,
    syncing,
    trigger,
  } = useSync();

  const { isAuthenticated, session } = useAuthContext();

  const isOnline = typeof navigator !== "undefined" ? navigator.onLine : true;

  return (
    <div className="space-y-4">
      <Header
        title="Cloud Sync"
        description="Automatically syncs your data when you're online and signed in"
        isMainTitle
      />

      {/* Auth Status */}
      {isAuthenticated ? (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-green-500/10 border border-green-500/20">
          <CheckCircle className="size-4 text-green-500" />
          <span className="text-sm">
            Signed in as <span className="font-medium">{session?.email}</span>
          </span>
        </div>
      ) : (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
          <XCircle className="size-4 text-yellow-500" />
          <span className="text-sm text-yellow-600 dark:text-yellow-400">
            Sign in to enable cloud sync
          </span>
        </div>
      )}

      {/* Connection & Sync Status */}
      <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
        {!isOnline ? (
          <>
            <WifiOff className="size-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              Offline — sync will resume when connected
            </span>
          </>
        ) : syncState.enabled ? (
          <>
            <Cloud className="size-4 text-green-500" />
            <span className="text-sm">Sync active</span>
            {syncState.lastSyncAt && (
              <span className="text-xs text-muted-foreground ml-auto">
                Last sync: {new Date(syncState.lastSyncAt).toLocaleTimeString()}
              </span>
            )}
          </>
        ) : isAuthenticated ? (
          <>
            <Wifi className="size-4 text-yellow-500" />
            <span className="text-sm text-yellow-600 dark:text-yellow-400">
              Connecting...
            </span>
          </>
        ) : (
          <>
            <CloudOff className="size-4 text-muted-foreground" />
            <span className="text-sm text-muted-foreground">
              Sync disabled — sign in to activate
            </span>
          </>
        )}
      </div>

      {/* Pending items */}
      {syncState.queueDepth > 0 && (
        <div className="flex items-center gap-2 p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/20">
          <Loader2 className="size-4 text-yellow-500 animate-spin" />
          <span className="text-sm text-yellow-600 dark:text-yellow-400">
            {syncState.queueDepth} item{syncState.queueDepth > 1 ? "s" : ""} pending sync
          </span>
        </div>
      )}

      {/* Manual Sync Trigger */}
      {isAuthenticated && isOnline && (
        <Button
          variant="outline"
          size="sm"
          disabled={syncing}
          onClick={trigger}
          className="cursor-pointer"
        >
          <RefreshCw
            className={`size-3 mr-1 ${syncing ? "animate-spin" : ""}`}
          />
          Sync Now
        </Button>
      )}
    </div>
  );
};
