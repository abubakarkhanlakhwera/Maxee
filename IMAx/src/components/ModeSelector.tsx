/**
 * ModeSelector — Dropdown to switch between modes in the overlay session window.
 * Shows "General ∨" style button that opens a mode selection popup.
 */

import { useState, useRef, useEffect } from "react";
import { useModes } from "@/hooks";
import {
  CheckIcon,
  ChevronDown,
  PlusIcon,
  LayoutGrid,
  SparklesIcon,
} from "lucide-react";

export const ModeSelector = () => {
  const { modes, selectedMode, selectMode } = useModes();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Close on click outside
  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handleKey);
    return () => document.removeEventListener("keydown", handleKey);
  }, [open]);

  const handleOpenModes = async () => {
    setOpen(false);
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      await invoke("open_dashboard");
    } catch {
      window.open("/dashboard/modes", "_blank");
    }
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-100 transition-colors rounded-full hover:bg-white/[0.07]"
      >
        <span className="font-medium">{selectedMode.name}</span>
        <ChevronDown className="size-3" />
      </button>

      {open && (
        <div className="absolute bottom-full mb-2 left-0 z-50 min-w-[180px] rounded-xl border border-white/[0.09] bg-zinc-900/95 shadow-2xl overflow-hidden backdrop-blur-xl animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-150">
          <div className="px-3 py-2 border-b border-white/[0.08]">
            <span className="text-xs font-medium text-zinc-400">
              Your Modes
            </span>
          </div>

          <div className="py-1 max-h-[200px] overflow-y-auto">
            {modes.filter((m) => m.is_active).map((mode) => {
              const isSelected = selectedMode.id === mode.id;
              return (
                <button
                  key={mode.id}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm transition-colors ${
                    isSelected
                      ? "text-zinc-100 font-medium"
                      : "text-zinc-400 hover:bg-white/[0.07]"
                  }`}
                  onClick={() => {
                    selectMode(mode.id);
                    setOpen(false);
                  }}
                >
                  <div className="flex items-center gap-2">
                    {mode.is_built_in ? (
                      <LayoutGrid className="size-3.5" />
                    ) : (
                      <SparklesIcon className="size-3.5" />
                    )}
                    <span>{mode.name}</span>
                  </div>
                  {isSelected && (
                    <CheckIcon className="size-3.5 text-primary" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="border-t border-white/[0.08] py-1">
            <button
              className="w-full flex items-center gap-2 px-3 py-2 text-sm text-zinc-400 hover:bg-white/[0.07] transition-colors"
              onClick={handleOpenModes}
            >
              <PlusIcon className="size-3.5" />
              <span>Create Mode</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
