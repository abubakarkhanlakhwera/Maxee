// Capture overlay component — full-screen transparent selection surface.
// T065: crosshair cursor, drag selection rectangle, Escape cancels.

import { useState, useRef, useCallback, useEffect } from "react";

interface SelectionRect {
  startX: number;
  startY: number;
  currentX: number;
  currentY: number;
}

function getMonitorLabel(): string {
  const params = new URLSearchParams(window.location.search);
  return params.get("monitor") || "capture-overlay-0";
}

export default function CaptureOverlay() {
  const [isDragging, setIsDragging] = useState(false);
  const [selection, setSelection] = useState<SelectionRect | null>(null);
  const selectionRef = useRef<SelectionRect | null>(null);
  const monitorLabel = useRef(getMonitorLabel());

  // Close overlay and clean up
  const closeOverlay = useCallback(async () => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("close_overlay_window", { label: monitorLabel.current });
    } catch {
      // Fallback: try closing the current window
      try {
        const { getCurrentWindow } = await import("@tauri-apps/api/window");
        await getCurrentWindow().close();
      } catch { /* not in tauri */ }
    }
  }, []);

  // Handle Escape key to cancel
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeOverlay();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeOverlay]);

  // Capture the selected area, emit result, and close
  const captureAndClose = useCallback(async (rect: SelectionRect) => {
    const x = Math.min(rect.startX, rect.currentX);
    const y = Math.min(rect.startY, rect.currentY);
    const width = Math.abs(rect.currentX - rect.startX);
    const height = Math.abs(rect.currentY - rect.startY);

    if (width < 10 || height < 10) {
      // Selection too small, just close
      await closeOverlay();
      return;
    }

    try {
      const { invoke } = await import("@tauri-apps/api/core");
      const { emit } = await import("@tauri-apps/api/event");

      // Crop the selected area from the stored full-monitor image
      const base64: string = await invoke("capture_selected_area", {
        monitorLabel: monitorLabel.current,
        x: Math.round(x),
        y: Math.round(y),
        width: Math.round(width),
        height: Math.round(height),
      });

      // Emit the captured image to the main window
      await emit("screenshot-captured", {
        base64,
        width: Math.round(width),
        height: Math.round(height),
      });

      // Close all capture overlay windows
      await invoke("close_overlay_window", { label: monitorLabel.current });
    } catch (err) {
      console.error("Capture failed:", err);
      await closeOverlay();
    }
  }, [closeOverlay]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const rect: SelectionRect = {
      startX: e.clientX,
      startY: e.clientY,
      currentX: e.clientX,
      currentY: e.clientY,
    };
    setIsDragging(true);
    setSelection(rect);
    selectionRef.current = rect;
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isDragging || !selectionRef.current) return;
    const updated: SelectionRect = {
      ...selectionRef.current,
      currentX: e.clientX,
      currentY: e.clientY,
    };
    selectionRef.current = updated;
    setSelection(updated);
  }, [isDragging]);

  const handleMouseUp = useCallback(() => {
    if (!isDragging || !selectionRef.current) return;
    setIsDragging(false);
    captureAndClose(selectionRef.current);
  }, [isDragging, captureAndClose]);

  // Compute rectangle for display
  const displayRect = selection
    ? {
        left: Math.min(selection.startX, selection.currentX),
        top: Math.min(selection.startY, selection.currentY),
        width: Math.abs(selection.currentX - selection.startX),
        height: Math.abs(selection.currentY - selection.startY),
      }
    : null;

  return (
    <div
      className="fixed inset-0 cursor-crosshair select-none"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.15)" }}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Selection rectangle preview */}
      {displayRect && displayRect.width > 0 && displayRect.height > 0 && (
        <div
          style={{
            position: "absolute",
            left: displayRect.left,
            top: displayRect.top,
            width: displayRect.width,
            height: displayRect.height,
            border: "2px solid #3b82f6",
            backgroundColor: "rgba(59, 130, 246, 0.1)",
            pointerEvents: "none",
          }}
        />
      )}

      {/* Instructions overlay */}
      {!isDragging && (
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: "50%",
            transform: "translate(-50%, -50%)",
            color: "white",
            fontSize: "16px",
            fontFamily: "system-ui, sans-serif",
            textShadow: "0 1px 4px rgba(0,0,0,0.7)",
            pointerEvents: "none",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "20px", marginBottom: "8px" }}>
            Click and drag to select area
          </div>
          <div style={{ opacity: 0.7 }}>
            Press Escape to cancel
          </div>
        </div>
      )}

      {/* Dimension indicator while dragging */}
      {isDragging && displayRect && displayRect.width > 30 && displayRect.height > 20 && (
        <div
          style={{
            position: "absolute",
            left: displayRect.left + displayRect.width / 2,
            top: displayRect.top + displayRect.height + 8,
            transform: "translateX(-50%)",
            color: "white",
            fontSize: "12px",
            fontFamily: "monospace",
            backgroundColor: "rgba(0,0,0,0.6)",
            padding: "2px 6px",
            borderRadius: "4px",
            pointerEvents: "none",
          }}
        >
          {Math.round(displayRect.width)} × {Math.round(displayRect.height)}
        </div>
      )}
    </div>
  );
}
