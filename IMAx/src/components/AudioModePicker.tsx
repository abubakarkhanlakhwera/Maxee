/**
 * AudioModePicker — Split button for toggling system audio capture and selecting
 * the audio listen mode (Auto / General) in the overlay toolbar.
 *
 * Auto:    Automatically detects questions from the transcript and responds.
 * General: Keeps listening; responds only when a verbal trigger phrase is spoken.
 */

import { useState, useEffect, useRef } from "react";
import {
  MicIcon,
  MicOffIcon,
  ChevronDownIcon,
  CheckIcon,
  ZapIcon,
  EarIcon,
} from "lucide-react";
import type { AudioListenMode } from "@/hooks/useSystemAudio";

interface AudioModePickerProps {
  /** Whether system audio capture is currently active */
  capturing: boolean;
  /** Current audio listen mode */
  audioMode: AudioListenMode;
  /** Toggle capture on/off */
  onToggleCapture: () => void;
  /** Change the audio listen mode */
  onSetMode: (mode: AudioListenMode) => void;
  /** Whether a transcription is currently being processed */
  isProcessing?: boolean;
}

const MODE_OPTIONS: { value: AudioListenMode; label: string; description: string; icon: React.ReactNode }[] = [
  {
    value: "auto",
    label: "Auto",
    description: "Detects questions and responds automatically",
    icon: <ZapIcon className="size-3.5" />,
  },
  {
    value: "general",
    label: "General",
    description: "Responds when you say \"give a response\"",
    icon: <EarIcon className="size-3.5" />,
  },
];

export const AudioModePicker = ({
  capturing,
  audioMode,
  onToggleCapture,
  onSetMode,
  isProcessing = false,
}: AudioModePickerProps) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  // Close on outside click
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

  // Close on Escape
  useEffect(() => {
    if (!open) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open]);

  const modeLabel = audioMode === "auto" ? "Auto" : "General";

  return (
    <div className="relative" ref={ref}>
      <div className="flex items-center">
        {/* Main mic toggle button */}
        <button
          onClick={onToggleCapture}
          className={`flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium rounded-l-full transition-all cursor-pointer ${
            capturing
              ? audioMode === "auto"
                ? "bg-red-500 text-white"
                : "bg-emerald-500 text-white"
              : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07]"
          }`}
          title={
            capturing
              ? `Listening (${modeLabel}) — click to stop`
              : `Start listening (${modeLabel})`
          }
        >
          {capturing ? (
            <MicIcon className="size-3" />
          ) : (
            <MicOffIcon className="size-3" />
          )}
          <span className="hidden min-[500px]:inline">
            {capturing ? modeLabel : "Mic"}
          </span>
          {capturing && (
            <span className="relative flex size-1.5">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${
                  isProcessing ? "bg-yellow-300" : "bg-white"
                }`}
              />
              <span
                className={`relative inline-flex size-1.5 rounded-full ${
                  isProcessing ? "bg-yellow-300" : "bg-white"
                }`}
              />
            </span>
          )}
        </button>

        {/* Dropdown chevron */}
        <button
          onClick={() => setOpen((prev) => !prev)}
          className={`flex items-center justify-center px-0.5 py-0.5 text-[11px] transition-all cursor-pointer rounded-r-full border-l ${
            capturing
              ? audioMode === "auto"
                ? "bg-red-500 text-white border-red-400/50 hover:bg-red-400"
                : "bg-emerald-500 text-white border-emerald-400/50 hover:bg-emerald-400"
              : "text-zinc-500 hover:text-zinc-200 hover:bg-white/[0.07] border-white/[0.08]"
          }`}
          title="Select audio mode"
        >
          <ChevronDownIcon
            className={`size-2.5 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      {/* Dropdown */}
      {open && (
        <div className="absolute bottom-full left-0 mb-1 w-56 bg-zinc-900/95 border border-white/[0.09] rounded-xl shadow-2xl overflow-hidden z-50 backdrop-blur-xl animate-in fade-in-0 zoom-in-95 slide-in-from-bottom-2 duration-150">
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500 border-b border-white/[0.08]">
            Audio Listen Mode
          </div>
          {MODE_OPTIONS.map((option) => {
            const isSelected = audioMode === option.value;
            return (
              <button
                key={option.value}
                onClick={() => {
                  onSetMode(option.value);
                  setOpen(false);
                }}
                className={`w-full flex items-start gap-2.5 px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  isSelected
                    ? "bg-white/[0.08] text-zinc-100"
                    : "text-zinc-400 hover:bg-white/[0.06]"
                }`}
              >
                <div className="mt-0.5 shrink-0">{option.icon}</div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium">{option.label}</span>
                    {isSelected && (
                      <CheckIcon className="size-3 text-emerald-400 shrink-0" />
                    )}
                  </div>
                  <span className="text-[10px] text-zinc-500 leading-tight">
                    {option.description}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
