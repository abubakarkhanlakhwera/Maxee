// Shortcuts settings page — list all shortcut actions with current key bindings,
// allow editing each binding via key capture, detect conflicts.

import { useState, useCallback, useEffect, useRef } from "react";
import { PageLayout } from "@/layouts";
import { Header, Button } from "@/components";
import { RotateCcw, AlertTriangle, Keyboard } from "lucide-react";
import { useShortcuts, SHORTCUT_ACTION_LABELS } from "@/hooks/useShortcuts";

/** Key capture input — records a keystroke combination */
function KeyCaptureInput({
  value,
  onChange,
  hasConflict,
}: {
  value: string;
  onChange: (key: string) => void;
  hasConflict: boolean;
}) {
  const [isCapturing, setIsCapturing] = useState(false);
  const inputRef = useRef<HTMLButtonElement>(null);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (!isCapturing) return;
      e.preventDefault();
      e.stopPropagation();

      // Ignore modifier-only presses
      if (["Control", "Shift", "Alt", "Meta"].includes(e.key)) return;

      const parts: string[] = [];
      if (e.ctrlKey) parts.push("Control");
      if (e.metaKey) parts.push("Super");
      if (e.altKey) parts.push("Alt");
      if (e.shiftKey) parts.push("Shift");

      // Map key names to Tauri accelerator format
      let key = e.key;
      if (key === "\\") key = "\\";
      else if (key === "ArrowUp") key = "Up";
      else if (key === "ArrowDown") key = "Down";
      else if (key === "ArrowLeft") key = "Left";
      else if (key === "ArrowRight") key = "Right";
      else if (key === "Escape") {
        setIsCapturing(false);
        return;
      }
      else if (key.length === 1) key = key.toUpperCase();

      parts.push(key);
      const combo = parts.join("+");
      onChange(combo);
      setIsCapturing(false);
    },
    [isCapturing, onChange]
  );

  useEffect(() => {
    if (isCapturing) {
      window.addEventListener("keydown", handleKeyDown, true);
      return () => window.removeEventListener("keydown", handleKeyDown, true);
    }
  }, [isCapturing, handleKeyDown]);

  const displayKey = value.replace(/Control/g, "Ctrl").replace(/Super/g, "Cmd");

  return (
    <button
      ref={inputRef}
      onClick={() => setIsCapturing(!isCapturing)}
      className={`
        px-3 py-1.5 text-xs font-mono rounded-md border cursor-pointer transition-all
        ${isCapturing
          ? "border-primary bg-primary/10 text-primary animate-pulse"
          : hasConflict
            ? "border-amber-500/50 bg-amber-500/10 text-amber-400"
            : "border-border bg-muted text-foreground hover:bg-accent"
        }
      `}
    >
      {isCapturing ? "Press keys..." : displayKey}
    </button>
  );
}

const ShortcutsSettings = () => {
  const { bindings, updateBinding, resetToDefaults, conflicts } = useShortcuts();

  const hasConflicts = Object.keys(conflicts).length > 0;

  return (
    <PageLayout title="Keyboard Shortcuts" description="Configure global keyboard shortcuts">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Header
            title="Global Shortcuts"
            description="These shortcuts work even when maxee is not focused"
            isMainTitle
          />
          <Button variant="outline" size="sm" onClick={resetToDefaults}>
            <RotateCcw className="size-3.5 mr-1.5" />
            Reset
          </Button>
        </div>

        {/* Conflict warning */}
        {hasConflicts && (
          <div className="flex items-center gap-2 p-3 rounded-lg bg-amber-500/10 border border-amber-500/20">
            <AlertTriangle className="size-4 text-amber-400 shrink-0" />
            <span className="text-sm text-amber-300">
              Some shortcuts conflict — they share the same key combination.
            </span>
          </div>
        )}

        {/* Shortcut list */}
        <div className="space-y-1 rounded-lg border border-border overflow-hidden">
          {Object.entries(bindings).map(([actionId, binding]) => {
            const label = SHORTCUT_ACTION_LABELS[actionId];
            if (!label) return null;

            // Check if this binding has a conflict
            const conflictingKey = Object.entries(conflicts).find(([, actions]) =>
              actions.includes(actionId)
            );

            return (
              <div
                key={actionId}
                className="flex items-center justify-between px-4 py-3 bg-card hover:bg-accent/50 transition-colors border-b border-border last:border-b-0"
              >
                <div className="flex items-center gap-3">
                  <Keyboard className="size-4 text-muted-foreground" />
                  <div>
                    <div className="text-sm font-medium">{label.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {label.description}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {conflictingKey && (
                    <AlertTriangle className="size-3.5 text-amber-400" />
                  )}
                  <KeyCaptureInput
                    value={binding.key}
                    onChange={(key) => updateBinding(actionId, { key })}
                    hasConflict={!!conflictingKey}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </PageLayout>
  );
};

export default ShortcutsSettings;
