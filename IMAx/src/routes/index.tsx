import { Routes, Route, Navigate } from "react-router-dom";
import {
  Dashboard,
  App,
  SystemPrompts,
  ViewChat,
  Settings,
  DevSpace,
  Shortcuts,
  Chats,
  Responses,
  CostAnalytics,
  AuthPage,
  AuthCallback,
} from "@/pages";
import { DashboardLayout } from "@/layouts";
import { useAuthContext } from "@/contexts/auth.context";
import { Loader2 } from "lucide-react";

/** Redirects to /auth if not authenticated */
const RequireAuth = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading } = useAuthContext();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/auth" replace />;
  }

  return <>{children}</>;
};

/** Redirects to /dashboard if already authenticated */
const GuestOnly = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading } = useAuthContext();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <>{children}</>;
};

export default function AppRoutes() {
  return (
    <Routes>
      {/* Public routes */}
      <Route
        path="/auth"
        element={
          <GuestOnly>
            <AuthPage />
          </GuestOnly>
        }
      />
      <Route path="/auth/callback" element={<AuthCallback />} />

      {/* Session floating window (rendered in its own Tauri window) */}
      <Route path="/session" element={<App />} />

      {/* Protected dashboard routes */}
      <Route
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/chats" element={<Chats />} />
        <Route path="/system-prompts" element={<SystemPrompts />} />
        <Route path="/chats/view/:conversationId" element={<ViewChat />} />
        <Route path="/shortcuts" element={<Shortcuts />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/responses" element={<Responses />} />
        <Route path="/cost-analytics" element={<CostAnalytics />} />
        <Route path="/dev-space" element={<DevSpace />} />
      </Route>

      {/* Default: redirect to auth or dashboard */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
