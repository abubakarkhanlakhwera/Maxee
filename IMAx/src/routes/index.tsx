import { Routes, Route, Navigate } from "react-router-dom";
import {
  Dashboard,
  App,
  ViewChat,
  Settings,
  DevSpace,
  Shortcuts,
  Chats,
  Responses,
  AuthPage,
  AuthCallback,
  ApiKeys,
  Modes,
  Traces,
  Profile,
} from "@/pages";
import { DashboardLayout } from "@/layouts";
import { useAuthContext } from "@/contexts/auth.context";
import { Loader2 } from "lucide-react";

/** Redirects to /auth if not authenticated */
const RequireAuth = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading } = useAuthContext();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center">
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
      <div className="flex h-screen w-screen items-center justify-center">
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

      {/* Overlay floating window (rendered in its own Tauri window) */}
      <Route
        path="/overlay"
        element={
          <RequireAuth>
            <App />
          </RequireAuth>
        }
      />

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
        <Route path="/chats/view/:conversationId" element={<ViewChat />} />
        <Route path="/shortcuts" element={<Shortcuts />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/responses" element={<Responses />} />
        <Route path="/api-keys" element={<ApiKeys />} />
        <Route path="/modes" element={<Modes />} />
        <Route path="/traces" element={<Traces />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/dev-space" element={<DevSpace />} />
      </Route>

      {/* Default: redirect to auth or dashboard */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
