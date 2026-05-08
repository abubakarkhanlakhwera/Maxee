/**
 * CompletionInput — Bottom input bar for the overlay.
 * Includes text input, file attachment indicator, and send/stop button.
 */

import { useRef, type KeyboardEvent } from "react";
import {
  SendIcon,
  SquareIcon,
  PaperclipIcon,
  XIcon,
  ImageIcon,
  FileIcon,
} from "lucide-react";
import { Input } from "@/components";
import type { AttachedFile } from "@/types/completion";
import { FILE_INPUT_ACCEPT } from "@/config";

interface CompletionInputProps {
  input: string;
  setInput: (value: string) => void;
  isLoading: boolean;
  isHidden: boolean;
  onSubmit: () => void;
  onStop: () => void;
  onClear: () => void;
  attachedFiles: AttachedFile[];
  onAddFiles: (files: File[]) => void;
  onRemoveFile: (id: string) => void;
  hasConversation: boolean;
}

export const CompletionInput = ({
  input,
  setInput,
  isLoading,
  isHidden,
  onSubmit,
  onStop,
  onClear,
  attachedFiles,
  onAddFiles,
  onRemoveFile,
  hasConversation,
}: CompletionInputProps) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (isLoading) return;
      onSubmit();
    }
  };

  const handlePaste = async (e: React.ClipboardEvent<HTMLInputElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;

    const pastedFiles: File[] = [];
    for (const item of items) {
      if (item.kind === "file") {
        const file = item.getAsFile();
        if (file) pastedFiles.push(file);
      }
    }

    if (pastedFiles.length > 0) {
      e.preventDefault();
      onAddFiles(pastedFiles);
    }
  };

  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      onAddFiles(files);
    }
    // Reset the input so the same file can be selected again
    e.target.value = "";
  };

  return (
    <div className="border-t border-white/[0.06]">
      {/* File attachments preview */}
      {attachedFiles.length > 0 && (
        <div className="flex items-center gap-1.5 px-3 pt-2 overflow-x-auto">
          {attachedFiles.map((file) => (
            <div
              key={file.id}
              className="flex items-center gap-1 rounded-full bg-white/[0.07] px-1.5 py-0.5 text-[10px] text-zinc-400 group"
            >
              {file.type.startsWith("image/") ? (
                <ImageIcon className="size-2.5" />
              ) : (
                <FileIcon className="size-2.5" />
              )}
              <span className="max-w-[60px] truncate">{file.name}</span>
              <button
                onClick={() => onRemoveFile(file.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <XIcon className="size-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Input row */}
      <div className="flex items-center gap-1.5 px-2.5 py-2">
        {/* File attach button */}
        <button
          onClick={handleFileClick}
          className="flex size-8 items-center justify-center rounded-full bg-white/[0.04] text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 transition-colors cursor-pointer"
          title="Attach file"
        >
          <PaperclipIcon className="size-3.5" />
        </button>

        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          multiple
          accept={FILE_INPUT_ACCEPT}
          onChange={handleFileChange}
        />

        {/* Text input */}
        <Input
          ref={inputRef}
          placeholder={
            hasConversation
              ? "Follow up..."
              : "Ask about your screen or conversation, or \u2191 \u21B5 for Assist"
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          disabled={isHidden}
          className="flex-1 rounded-full border border-white/[0.07] bg-white/[0.06] shadow-none focus-visible:ring-1 focus-visible:ring-blue-400/25 text-sm h-9 px-3 text-zinc-100 placeholder:text-zinc-500"
        />

        {/* Clear conversation */}
        {hasConversation && !isLoading && (
          <button
            onClick={onClear}
            className="flex size-8 items-center justify-center rounded-full bg-white/[0.04] text-zinc-500 hover:bg-white/[0.08] hover:text-zinc-200 transition-colors cursor-pointer"
            title="New conversation"
          >
            <XIcon className="size-3.5" />
          </button>
        )}

        {/* Send / Stop button */}
        {isLoading ? (
          <button
            onClick={onStop}
            className="flex size-8 items-center justify-center rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-300 transition-colors cursor-pointer"
            title="Stop generating"
          >
            <SquareIcon className="size-3" />
          </button>
        ) : (
          <button
            onClick={onSubmit}
            disabled={!input.trim() && attachedFiles.length === 0}
            className="flex size-8 items-center justify-center rounded-full bg-blue-500 hover:bg-blue-400 text-white shadow-[0_0_20px_rgba(59,130,246,0.28)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed disabled:shadow-none"
            title="Send"
          >
            <SendIcon className="size-3" />
          </button>
        )}
      </div>
    </div>
  );
};
