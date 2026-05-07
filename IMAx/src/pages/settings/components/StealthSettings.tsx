import { useCallback } from "react";
import { Switch, Label, Header } from "@/components";
import { ShieldCheck } from "lucide-react";
import { useApp } from "@/contexts";

export const StealthSettings = () => {
  const {
    customizable,
    toggleAppIconVisibility,
    toggleContentProtected,
    toggleInvisibleCursor,
  } = useApp();

  const handleInvisibleCursorChange = useCallback(
    (checked: boolean) => {
      toggleInvisibleCursor(checked);
    },
    [toggleInvisibleCursor]
  );

  const handleContentProtectionChange = useCallback(
    async (checked: boolean) => {
      await toggleContentProtected(checked);
    },
    [toggleContentProtected]
  );

  const handleHideFromTaskbar = useCallback(
    async (hidden: boolean) => {
      try {
        await toggleAppIconVisibility(!hidden);
      } catch {
        // Not in Tauri context
      }
    },
    [toggleAppIconVisibility]
  );

  return (
    <div className="space-y-4">
      <Header
        title="Stealth Mode"
        description="Control maxee visibility in screen recordings, taskbar, and cursor"
        isMainTitle
      />

      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <ShieldCheck className="size-4 text-muted-foreground" />
          <div>
            <Label className="text-sm font-medium">Content Protection</Label>
            <p className="text-xs text-muted-foreground mt-1">
              {customizable.stealth.contentProtected
                ? "maxee is invisible in screen recordings and screenshots"
                : "maxee is visible in screen recordings and screenshots"}
            </p>
          </div>
        </div>
        <Switch
          checked={customizable.stealth.contentProtected}
          onCheckedChange={handleContentProtectionChange}
          aria-label="Toggle maxee content protection"
        />
      </div>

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
          checked={customizable.stealth.invisibleCursor}
          onCheckedChange={handleInvisibleCursorChange}
          aria-label="Toggle invisible cursor"
        />
      </div>

      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div>
            <Label className="text-sm font-medium">Hide from Taskbar</Label>
            <p className="text-xs text-muted-foreground mt-1">
              Remove maxee icon from the system taskbar/dock
            </p>
          </div>
        </div>
        <Switch
          checked={!customizable.appIcon.isVisible}
          onCheckedChange={(checked) => handleHideFromTaskbar(checked)}
          aria-label="Toggle taskbar visibility"
        />
      </div>
    </div>
  );
};
