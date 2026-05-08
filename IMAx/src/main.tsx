import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "@/contexts/theme.context";
import { AuthProvider } from "@/contexts/auth.context";
import { AppProvider } from "@/contexts/app.context";
import { SessionProvider } from "@/contexts/session.context";
import AppRoutes from "@/routes";
import SessionApp from "@/pages/app";
import type { WindowLabel } from "@/types/modes";
import "./global.css";

/**
 * Resolve the Tauri window label SYNCHRONOUSLY at startup.
 *
 * Tauri v2 injects `window.__TAURI_INTERNALS__` before any JS executes,
 * so we can read the label without an async dynamic import.  This avoids
 * the blank-window race condition on Windows where the dynamic import
 * chunk could fail to load in a new WebView2 instance.
 *
 * Falls back to "dashboard" when running in a browser (non-Tauri).
 */
function getWindowLabel(): WindowLabel {
  try {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const internals = (window as any).__TAURI_INTERNALS__;
    if (internals?.metadata?.currentWindow?.label) {
      return internals.metadata.currentWindow.label as WindowLabel;
    }
  } catch {
    // Not in Tauri
  }
  return "dashboard";
}

/** Dashboard: full provider/router stack */
function DashboardRoot() {
  return (
    <BrowserRouter>
      <ThemeProvider forcedTheme="light" persistForcedTheme>
        <AuthProvider>
          <SessionProvider>
            <AppProvider>
              <AppRoutes />
            </AppProvider>
          </SessionProvider>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

/** Overlay (main window): minimal providers, lazy-loaded OverlayApp */
const OverlayApp = React.lazy(() => import("@/components/OverlayApp"));

function OverlayRoot() {
  return (
    <ThemeProvider forcedTheme="dark">
      <AppProvider>
        <React.Suspense fallback={<div className="h-13.5 w-150" />}>
          <OverlayApp />
        </React.Suspense>
      </AppProvider>
    </ThemeProvider>
  );
}

/** Capture overlay: no providers, lazy-loaded CaptureOverlay */
const CaptureOverlay = React.lazy(() => import("@/components/CaptureOverlay"));

function CaptureRoot() {
  return (
    <React.Suspense fallback={<div className="w-screen h-screen" />}>
      <CaptureOverlay />
    </React.Suspense>
  );
}

/** Session window: full providers + direct session app (no router path dependency) */
function SessionRoot() {
  // Mark html as overlay-transparent so CSS removes all white backgrounds
  // Also force .dark so streamdown code blocks use dark theme variants
  React.useEffect(() => {
    document.documentElement.classList.add("overlay-transparent", "dark");
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);

  return (
    <ThemeProvider forcedTheme="dark">
      <AuthProvider>
        <SessionProvider>
          <AppProvider>
            <SessionApp />
          </AppProvider>
        </SessionProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

/** Top-level error fallback when providers themselves throw */
function CriticalError() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100vh",
        width: "100vw",
        background: "#18181b",
        color: "#a1a1aa",
        fontFamily: "system-ui, sans-serif",
        textAlign: "center",
        padding: "2rem",
      }}
    >
      <div>
        <p style={{ fontSize: "1rem", marginBottom: "0.75rem" }}>
          Something went wrong. Please restart maxee.
        </p>
        <button
          onClick={() => window.location.reload()}
          style={{
            border: "1px solid #3f3f46",
            background: "#27272a",
            color: "#e4e4e7",
            padding: "0.5rem 1.25rem",
            borderRadius: "0.5rem",
            cursor: "pointer",
            fontSize: "0.875rem",
          }}
        >
          Reload
        </button>
      </div>
    </div>
  );
}

/** App shell that routes based on Tauri window label (resolved synchronously) */
function AppShell() {
  // Synchronous — no loading state, no null, no blank flash
  const label = getWindowLabel();

  if (label === "dashboard") return <DashboardRoot />;
  if (label === "overlay") return <SessionRoot />;
  if (label.startsWith("capture-overlay-")) return <CaptureRoot />;
  if (label === "main") return <OverlayRoot />; // overlay bar (created dynamically)
  return <DashboardRoot />; // fallback
}

/**
 * Wrap the entire app in a class-component ErrorBoundary so that
 * provider-level errors (AuthProvider, AppProvider, etc.) don't
 * produce a blank white window.
 */
class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[maxee] Root error boundary caught:", error, info);
  }
  render() {
    if (this.state.hasError) return <CriticalError />;
    return this.props.children;
  }
}

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <RootErrorBoundary>
      <AppShell />
    </RootErrorBoundary>
  </React.StrictMode>
);
