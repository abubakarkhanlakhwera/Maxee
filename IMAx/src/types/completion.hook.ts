import {
  Dispatch,
  SetStateAction,
  RefObject,
  KeyboardEvent,
  ChangeEvent,
  ClipboardEvent,
} from "react";
import type { AttachedFile, ChatMessage } from "./completion";

/**
 * Type definition for the useCompletion hook return value.
 * Required properties match what useCompletion() actually returns.
 * Optional properties are from pluely features not yet implemented in IMAx.
 */
export interface UseCompletionReturn {
  // Returned by useCompletion hook
  input: string;
  setInput: (value: string) => void;
  response: string;
  isLoading: boolean;
  error: string | null;
  attachedFiles: AttachedFile[];
  meetingContextText?: string;
  setMeetingContextText?: (value: string) => void;
  meetingContextFiles?: AttachedFile[];
  currentConversationId: string | null;
  conversationHistory: ChatMessage[];
  metadata?: Record<string, unknown> | null;
  submitMessage?: (messageText?: string, extraFiles?: AttachedFile[], options?: { rapid?: boolean }) => Promise<void>;
  stopGeneration?: () => void;
  clearState?: () => void;
  addFiles?: (files: File[]) => void;
  removeFile: (fileId: string) => void;
  addMeetingContextFiles?: (files: File[]) => void;
  removeMeetingContextFile?: (fileId: string) => void;
  clearMeetingContext?: () => void;

  // Optional - used by components but may not be provided by the hook
  setResponse?: (value: string) => void;
  addFile?: (file: File) => Promise<void>;
  clearFiles?: () => void;
  submit?: (speechText?: string) => Promise<void>;
  cancel?: () => void;
  reset?: () => void;
  setState?: Dispatch<SetStateAction<any>>;
  enableVAD?: boolean;
  setEnableVAD?: Dispatch<SetStateAction<boolean>>;
  micOpen?: boolean;
  setMicOpen?: Dispatch<SetStateAction<boolean>>;
  loadConversation?: (conversation: any) => void;
  startNewConversation?: () => void;
  messageHistoryOpen?: boolean;
  setMessageHistoryOpen?: Dispatch<SetStateAction<boolean>>;
  keepEngaged?: boolean;
  setKeepEngaged?: Dispatch<SetStateAction<boolean>>;
  screenshotConfiguration?: any;
  setScreenshotConfiguration?: Dispatch<SetStateAction<any>>;
  handleScreenshotSubmit?: (base64: string, prompt?: string) => Promise<void>;
  handleFileSelect?: (e: ChangeEvent<HTMLInputElement>) => void;
  handleKeyPress?: (e: KeyboardEvent) => void;
  handlePaste?: (e: ClipboardEvent) => Promise<void>;
  isPopoverOpen?: boolean;
  scrollAreaRef?: RefObject<HTMLDivElement | null>;
  resizeWindow?: (expanded: boolean) => Promise<void>;
  isFilesPopoverOpen?: boolean;
  setIsFilesPopoverOpen?: Dispatch<SetStateAction<boolean>>;
  onRemoveAllFiles?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
  captureScreenshot?: () => Promise<void>;
  isScreenshotLoading?: boolean;
}
