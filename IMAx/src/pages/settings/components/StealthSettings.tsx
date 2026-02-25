// Stealth settings — invisible cursor, taskbar hiding, content protection toggles

import { useState, useCallback, useEffect } from "react";
import { Switch, Label, Header } from "@/components";
import { ShieldCheck } from "lucide-react";

export const StealthSettings = () => {
  const [invisibleCursor, setInvisibleCursor] = useState(() => {
    try {
      return localStorage.getItem("imax_invisible_cursor") === "true";
    } catch {
      return false;
    }
  });

  const [contentProtected, setContentProtected] = useState(true);

  // Load content protection state from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem("imax_content_protected");
      if (saved !== null) setContentProtected(saved !== "false");
    } catch { /* defaults to true */ }
  }, []);

  const handleInvisibleCursorChange = useCallback((checked: boolean) => {
    setInvisibleCursor(checked);
    try {
      localStorage.setItem("imax_invisible_cursor", String(checked));
    } catch { /* noop */ }
  }, []);

  const handleContentProtectionChange = useCallback(async (allowed: boolean) => {
    // "allowed" means "Allow screenshots of IMAx" — so content protection is the inverse
    const protect = !allowed;
    setContentProtected(protect);
    try {
      localStorage.setItem("imax_content_protected", String(protect));
      const { getCurrentWindow } = await import("@tauri-apps/api/window");
      await getCurrentWindow().setContentProtected(protect);
    } catch {
      // Not in Tauri context
    }
  }, []);

  const handleHideFromTaskbar = useCallback(async (hidden: boolean) => {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("set_app_icon_visibility", { visible: !hidden });
    } catch {
      // Not in Tauri context
    }
  }, []);

  return (
    <div className="space-y-4">
      <Header
        title="Stealth Mode"
        description="Control IMAx visibility in screen recordings, taskbar, and cursor"
        isMainTitle
      />

      {/* Content Protection */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <ShieldCheck className="size-4 text-muted-foreground" />
          <div>
            <Label className="text-sm font-medium">Content Protection</Label>
            <p className="text-xs text-muted-foreground mt-1">
              {contentProtected
                ? "IMAx is invisible in screen recordings and screenshots"
                : "IMAx is visible in screen recordings and screenshots"}
            </p>
          </div>
        </div>
        <Switch
          checked={!contentProtected}
          onCheckedChange={handleContentProtectionChange}
          aria-label="Allow screenshots of IMAx"
        />
      </div>

      {/* Invisible Cursor */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div>
            <Label className="text-sm font-medium">Invisible Cursor</Label>
            <p className="text-xs text-muted-foreground mt-1">
              Hide cursor when hovering over the overlay
            </p>
          </div>
        </div>
        <Switch
          checked={invisibleCursor}
          onCheckedChange={handleInvisibleCursorChange}
          aria-label="Toggle invisible cursor"
        />
      </div>

      {/* Hide from Taskbar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div>
            <Label className="text-sm font-medium">Hide from Taskbar</Label>
            <p className="text-xs text-muted-foreground mt-1">
              Remove IMAx icon from the system taskbar/dock
            </p>
          </div>
        </div>
        <Switch
          defaultChecked={true}
          onCheckedChange={(checked) => handleHideFromTaskbar(checked)}
          aria-label="Toggle taskbar visibility"
        />
      </div>
    </div>
  );
};
