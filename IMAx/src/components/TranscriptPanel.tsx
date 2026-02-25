// TranscriptPanel — Displays real-time transcription text from useSystemAudio hook.
// Auto-scrolls, shows speaker timestamp per utterance.

import { useRef, useEffect } from "react";
import { ScrollTextIcon } from "lucide-react";

interface Transcription {
  text: string;
  timestamp: number;
}

interface TranscriptPanelProps {
  transcriptions: Transcription[];
  capturing: boolean;
  isProcessing: boolean;
}

export function TranscriptPanel({
  transcriptions,
  capturing,
  isProcessing,
}: TranscriptPanelProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom on new transcriptions
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [transcriptions.length]);

  if (transcriptions.length === 0) {
    return (
      <div className="flex-1 flex items-center justify-center p-4">
        <div className="text-center space-y-2">
          <ScrollTextIcon className="size-8 text-zinc-600 mx-auto" />
          <p className="text-xs text-zinc-500">
            {capturing
              ? isProcessing
                ? "Processing audio..."
                : "Listening for speech..."
              : "Start system audio capture to see live transcriptions here"}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className="flex-1 overflow-y-auto p-3 space-y-2 [&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-zinc-700 [&::-webkit-scrollbar-thumb]:rounded-full"
    >
      {transcriptions.map((t, i) => (
        <div
          key={i}
          className="text-xs text-zinc-300 bg-zinc-800/50 rounded-lg px-3 py-2"
        >
          <span className="text-zinc-500 text-[10px] mr-2">
            {new Date(t.timestamp).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </span>
          {t.text}
        </div>
      ))}
      {isProcessing && (
        <div className="text-[10px] text-zinc-500 animate-pulse px-3">
          Processing...
        </div>
      )}
    </div>
  );
}
