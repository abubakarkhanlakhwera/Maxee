import { useState } from "react";
import { Switch, Label, Input, Button, Header } from "@/components";
import { useSync, useAuth } from "@/hooks";
import { updateSettings } from "@/lib/api";
import {
  Cloud,
  CloudOff,
  RefreshCw,
  CheckCircle,
  XCircle,
  LogIn,
  LogOut,
  Loader2,
} from "lucide-react";

export const SyncSettings = () => {
  const {
    syncState,
    syncing,
    testing,
    testResult,
    trigger,
    testConnection,
    clearTestResult,
  } = useSync();

  const { session, isAuthenticated, loading: authLoading, error: authError, login, signup, logout, clearError } = useAuth();

  const [supabaseUrl, setSupabaseUrl] = useState("");
  const [supabaseAnonKey, setSupabaseAnonKey] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignup, setIsSignup] = useState(false);
  const [saving, setSaving] = useState(false);

  const handleTestConnection = async () => {
    clearTestResult();
    await testConnection(supabaseUrl, supabaseAnonKey);
  };

  const handleToggleSync = async (enabled: boolean) => {
    setSaving(true);
    try {
      await updateSettings({
        supabase_url: supabaseUrl || undefined,
        supabase_anon_key: supabaseAnonKey || undefined,
        supabase_sync_enabled: enabled,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAuth = async () => {
    clearError();
    if (isSignup) {
      await signup(email, password);
    } else {
      await login(email, password);
    }
  };

  return (
    <div className="space-y-4">
      <Header
        title="Cloud Sync"
        description="Sync your data across devices using Supabase"
        isMainTitle
      />

      {/* Sync Status */}
      <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50">
        {syncState.enabled ? (
          <Cloud className="size-4 text-green-500" />
        ) : (
          <CloudOff className="size-4 text-muted-foreground" />
        )}
        <span className="text-sm">
          {syncState.enabled ? "Sync enabled" : "Sync disabled — running offline only"}
        </span>
        {syncState.enabled && syncState.lastSyncAt && (
          <span className="text-xs text-muted-foreground ml-auto">
            Last sync: {new Date(syncState.lastSyncAt).toLocaleTimeString()}
          </span>
        )}
        {syncState.enabled && syncState.queueDepth > 0 && (
          <span className="text-xs text-yellow-500 ml-2">
            {syncState.queueDepth} pending
          </span>
        )}
      </div>

      {/* Supabase Configuration */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Label htmlFor="supabase-url" className="text-sm font-medium">
            Supabase URL
          </Label>
          <Input
            id="supabase-url"
            type="url"
            placeholder="https://your-project.supabase.co"
            value={supabaseUrl}
            onChange={(e) => setSupabaseUrl(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="supabase-key" className="text-sm font-medium">
            Supabase Anon Key
          </Label>
          <Input
            id="supabase-key"
            type="password"
            placeholder="eyJhbGciOiJIUzI1NiIsInR..."
            value={supabaseAnonKey}
            onChange={(e) => setSupabaseAnonKey(e.target.value)}
          />
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={!supabaseUrl || !supabaseAnonKey || testing}
            onClick={handleTestConnection}
          >
            {testing ? (
              <Loader2 className="size-3 mr-1 animate-spin" />
            ) : null}
            Test Connection
          </Button>

          {testResult && (
            <span className="flex items-center gap-1 text-xs">
              {testResult.connected ? (
                <>
                  <CheckCircle className="size-3 text-green-500" />
                  <span className="text-green-500">
                    Connected ({testResult.tablesFound} tables)
                  </span>
                </>
              ) : (
                <>
                  <XCircle className="size-3 text-red-500" />
                  <span className="text-red-500">
                    {testResult.error || "Connection failed"}
                  </span>
                </>
              )}
            </span>
          )}
        </div>
      </div>

      {/* Enable/Disable Toggle */}
      <div className="flex items-center justify-between pt-2">
        <div>
          <Label className="text-sm font-medium">Enable Sync</Label>
          <p className="text-xs text-muted-foreground mt-0.5">
            Automatically sync data with Supabase in the background
          </p>
        </div>
        <Switch
          checked={syncState.enabled}
          onCheckedChange={handleToggleSync}
          disabled={saving || (!supabaseUrl && !syncState.enabled)}
          aria-label="Toggle cloud sync"
        />
      </div>

      {/* Manual Sync Trigger */}
      {syncState.enabled && (
        <Button
          variant="outline"
          size="sm"
          disabled={syncing}
          onClick={trigger}
        >
          <RefreshCw className={`size-3 mr-1 ${syncing ? "animate-spin" : ""}`} />
          Sync Now
        </Button>
      )}

      {/* Auth Section */}
      <div className="space-y-3 pt-4 border-t border-border">
        <Header
          title="Authentication"
          description="Sign in to sync data across devices"
          isMainTitle
        />

        {isAuthenticated ? (
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">{session?.email}</p>
              <p className="text-xs text-muted-foreground">Signed in</p>
            </div>
            <Button variant="outline" size="sm" disabled={authLoading} onClick={logout}>
              <LogOut className="size-3 mr-1" />
              Sign Out
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="auth-email" className="text-sm">Email</Label>
              <Input
                id="auth-email"
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="auth-password" className="text-sm">Password</Label>
              <Input
                id="auth-password"
                type="password"
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>

            {authError && (
              <p className="text-xs text-red-500">{authError}</p>
            )}

            <div className="flex items-center gap-2">
              <Button
                size="sm"
                disabled={!email || !password || authLoading}
                onClick={handleAuth}
              >
                {authLoading ? (
                  <Loader2 className="size-3 mr-1 animate-spin" />
                ) : (
                  <LogIn className="size-3 mr-1" />
                )}
                {isSignup ? "Sign Up" : "Sign In"}
              </Button>
              <button
                className="text-xs text-muted-foreground hover:text-foreground underline"
                onClick={() => {
                  setIsSignup(!isSignup);
                  clearError();
                }}
              >
                {isSignup ? "Already have an account?" : "Create account"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
