import { useState, useEffect, useRef, useCallback } from "react";
import { MonitorIcon, ChevronDownIcon, CheckIcon } from "lucide-react";
import type { MonitorInfo } from "@/types/modes";

interface ScreenPickerProps {
  /** Whether screen capture is active */
  active: boolean;
  /** Toggle screen capture on/off */
  onToggle: () => void;
  /** Currently selected monitor index (null = auto/primary) */
  selectedMonitor: number | null;
  /** Called when user selects a monitor */
  onSelectMonitor: (index: number | null) => void;
  /** Whether a capture is currently in progress */
  capturing?: boolean;
}

export const ScreenPicker = ({
  active,
  onToggle,
  selectedMonitor,
  onSelectMonitor,
  capturing = false,
}: ScreenPickerProps) => {
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Fetch monitors on mount
  useEffect(() => {
    (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        const result = await invoke<MonitorInfo[]>("list_monitors");
        setMonitors(result);
      } catch {
        // Not in Tauri or command unavailable
      }
    })();
  }, []);

  // Close dropdown on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleToggleDropdown = useCallback(
    (e: React.MouseEvent) => {
      e.stopPropagation();
      if (monitors.length > 1) {
        setOpen((prev) => !prev);
      }
    },
    [monitors.length],
  );

  return (
    <div className="relative" ref={ref}>
      <div className="flex items-center">
        {/* Main Screen button */}
        <button
          onClick={onToggle}
          className={`flex items-center gap-1 px-2 py-1 text-xs font-medium transition-all cursor-pointer ${
            monitors.length > 1 ? "rounded-l-lg" : "rounded-lg"
          } ${
            active
              ? "bg-blue-500 text-white shadow-sm shadow-blue-500/30"
              : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07]"
          } ${capturing ? "opacity-60 pointer-events-none" : ""}`}
          title={active ? "Disable screen capture" : "Enable screen capture"}
        >
          <MonitorIcon className="size-3" />
          <span className="hidden min-[520px]:inline">Screen</span>
          {capturing && (
            <span className="relative flex size-1.5 ml-0.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
              <span className="relative inline-flex size-1.5 rounded-full bg-white" />
            </span>
          )}
        </button>

        {/* Dropdown arrow — only if multiple monitors */}
        {monitors.length > 1 && (
          <button
            onClick={handleToggleDropdown}
            className={`flex items-center justify-center px-1 py-1 text-xs transition-all cursor-pointer rounded-r-lg border-l ${
              active
                ? "bg-blue-500 text-white border-blue-400/50 hover:bg-blue-400"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.07] border-white/[0.08]"
            }`}
            title="Select monitor"
          >
            <ChevronDownIcon className={`size-3 transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
        )}
      </div>

      {/* Dropdown */}
      {open && monitors.length > 1 && (
        <div className="absolute bottom-full left-0 mb-1 w-52 bg-zinc-900/95 border border-white/[0.09] rounded-xl shadow-2xl overflow-hidden z-50 backdrop-blur-xl">
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 border-b border-white/[0.08]">
            Select Monitor
          </div>
          {monitors.map((monitor, i) => (
            <button
              key={monitor.label}
              onClick={() => {
                onSelectMonitor(i);
                setOpen(false);
              }}
              className={`flex items-center gap-2 w-full px-2.5 py-2 text-xs text-left transition-colors cursor-pointer ${
                selectedMonitor === i
                  ? "bg-blue-600/20 text-blue-300"
                  : "text-zinc-300 hover:bg-white/[0.07]"
              }`}
            >
              <MonitorIcon className="size-3.5 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="truncate font-medium">{monitor.name}</div>
                <div className="text-[10px] text-zinc-500">
                  {monitor.width}×{monitor.height}
                  {monitor.is_primary && " · Primary"}
                </div>
              </div>
              {selectedMonitor === i && <CheckIcon className="size-3.5 text-blue-400 shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
