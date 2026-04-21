import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { DashboardLayout } from "@/layouts";
import { useAuthContext } from "@/contexts/auth.context";
import { isOnboardingComplete } from "@/lib/onboarding";
import { Loader2 } from "lucide-react";

// Eager-loaded: critical entry points
import { App, AuthPage, AuthCallback } from "@/pages";

// Lazy-loaded: dashboard pages (code-split per route)
const Dashboard = lazy(() => import("@/pages/dashboard"));
const Chats = lazy(() => import("@/pages/chats"));
const ViewChat = lazy(() => import("@/pages/chats/components/View"));
const Settings = lazy(() => import("@/pages/settings"));
const DevSpace = lazy(() => import("@/pages/dev"));
const Shortcuts = lazy(() => import("@/pages/shortcuts"));
const Responses = lazy(() => import("@/pages/responses"));
const ApiKeys = lazy(() => import("@/pages/api-keys"));
const Modes = lazy(() => import("@/pages/modes"));
const Traces = lazy(() => import("@/pages/traces"));
const Profile = lazy(() => import("@/pages/profile"));
const Onboarding = lazy(() => import("@/pages/onboarding"));

const PageLoader = () => (
  <div className="flex h-full w-full items-center justify-center py-24">
    <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
  </div>
);

/** Redirects to /auth if not authenticated */
const RequireAuth = ({
  children,
  requireOnboarding = true,
}: {
  children: React.ReactNode;
  requireOnboarding?: boolean;
}) => {
  const { isAuthenticated, loading, session } = useAuthContext();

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

  if (requireOnboarding && !isOnboardingComplete(session?.userId)) {
    return <Navigate to="/onboarding" replace />;
  }

  return <>{children}</>;
};

/** Redirects to /dashboard if already authenticated */
const GuestOnly = ({ children }: { children: React.ReactNode }) => {
  const { isAuthenticated, loading, session } = useAuthContext();

  if (loading) {
    return (
      <div className="flex h-screen w-screen items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isAuthenticated) {
    const target = isOnboardingComplete(session?.userId)
      ? "/dashboard"
      : "/onboarding";
    return <Navigate to={target} replace />;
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

      <Route
        path="/onboarding"
        element={
          <RequireAuth requireOnboarding={false}>
            <Suspense fallback={<PageLoader />}><Onboarding /></Suspense>
          </RequireAuth>
        }
      />

      {/* Overlay floating window (rendered in its own Tauri window) */}
      <Route
        path="/overlay"
        element={
          <RequireAuth>
            <App />
          </RequireAuth>
        }
      />

      {/* Protected dashboard routes — lazy-loaded with Suspense */}
      <Route
        element={
          <RequireAuth>
            <DashboardLayout />
          </RequireAuth>
        }
      >
        <Route path="/dashboard" element={<Suspense fallback={<PageLoader />}><Dashboard /></Suspense>} />
        <Route path="/chats" element={<Suspense fallback={<PageLoader />}><Chats /></Suspense>} />
        <Route path="/chats/view/:conversationId" element={<Suspense fallback={<PageLoader />}><ViewChat /></Suspense>} />
        <Route path="/shortcuts" element={<Suspense fallback={<PageLoader />}><Shortcuts /></Suspense>} />
        <Route path="/settings" element={<Suspense fallback={<PageLoader />}><Settings /></Suspense>} />
        <Route path="/responses" element={<Suspense fallback={<PageLoader />}><Responses /></Suspense>} />
        <Route path="/api-keys" element={<Suspense fallback={<PageLoader />}><ApiKeys /></Suspense>} />
        <Route path="/modes" element={<Suspense fallback={<PageLoader />}><Modes /></Suspense>} />
        <Route path="/traces" element={<Suspense fallback={<PageLoader />}><Traces /></Suspense>} />
        <Route path="/profile" element={<Suspense fallback={<PageLoader />}><Profile /></Suspense>} />
        <Route path="/dev-space" element={<Suspense fallback={<PageLoader />}><DevSpace /></Suspense>} />
      </Route>

      {/* Default: redirect to auth or dashboard */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
