// Overlay app wrapper — minimal providers, renders the collapsed-bar overlay.

import { useEffect } from "react";
import { OverlayBar } from "./OverlayBar";

export default function OverlayApp() {
  useEffect(() => {
    // Position at top-center on mount
    (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("position_window_top_center");
      } catch {
        // Browser fallback — no positioning needed
      }
    })();

    // Set transparent background
    document.documentElement.classList.add("overlay-transparent");
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
  }, []);

  return (
    <div className="flex items-start justify-center">
      <OverlayBar />
    </div>
  );
}
