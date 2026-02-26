/**
 * ThreadList — Sliding panel that shows conversation threads.
 * Lets user browse, select, pin, delete, and start new threads.
 */

import {
  PlusIcon,
  Trash2Icon,
  PinIcon,
  MessageSquareIcon,
  Loader2,
  RefreshCwIcon,
} from "lucide-react";
import { ScrollArea } from "@/components";
import type { ThreadSummary } from "@/hooks/useThreads";

interface ThreadListProps {
  threads: ThreadSummary[];
  isLoading: boolean;
  activeThreadId: string | null;
  onSelect: (id: string) => void;
  onNew: () => void;
  onDelete: (id: string) => void;
  onPin: (id: string) => void;
  onRefresh: () => void;
}

const timeAgo = (dateStr: string): string => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
};

export const ThreadList = ({
  threads,
  isLoading,
  activeThreadId,
  onSelect,
  onNew,
  onDelete,
  onPin,
  onRefresh,
}: ThreadListProps) => {
  // Sort: pinned first, then by updated_at desc
  const sorted = [...threads].sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.updated_at).getTime() - new Date(a.updated_at).getTime();
  });

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center gap-1.5 px-2.5 py-2 border-b border-zinc-700/40 shrink-0">
        <MessageSquareIcon className="size-3.5 text-zinc-400" />
        <span className="text-xs font-semibold text-zinc-300 flex-1">Threads</span>
        <button
          onClick={onRefresh}
          className="flex size-5 items-center justify-center rounded hover:bg-zinc-700/60 text-zinc-500 hover:text-zinc-300 transition-colors cursor-pointer"
          title="Refresh"
        >
          <RefreshCwIcon className={`size-3 ${isLoading ? "animate-spin" : ""}`} />
        </button>
        <button
          onClick={onNew}
          className="flex size-5 items-center justify-center rounded bg-blue-600 hover:bg-blue-500 text-white transition-colors cursor-pointer"
          title="New thread"
        >
          <PlusIcon className="size-3" />
        </button>
      </div>

      {/* Thread list */}
      <ScrollArea className="flex-1">
        <div className="py-1">
          {sorted.length === 0 && !isLoading && (
            <p className="text-[11px] text-zinc-600 text-center py-6 select-none">
              No conversations yet
            </p>
          )}

          {isLoading && sorted.length === 0 && (
            <div className="flex items-center justify-center py-6">
              <Loader2 className="size-4 text-zinc-500 animate-spin" />
            </div>
          )}

          {sorted.map((thread) => (
            <div
              key={thread.id}
              onClick={() => onSelect(thread.id)}
              className={`group flex items-start gap-2 px-2.5 py-1.5 cursor-pointer transition-colors ${
                activeThreadId === thread.id
                  ? "bg-blue-600/15 border-l-2 border-blue-500"
                  : "hover:bg-zinc-800/60 border-l-2 border-transparent"
              }`}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1">
                  {thread.pinned && (
                    <PinIcon className="size-2.5 text-amber-400 shrink-0 rotate-45" />
                  )}
                  <span className="text-[11px] font-medium text-zinc-300 truncate leading-tight">
                    {thread.title}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-[10px] text-zinc-600">
                    {thread.message_count} msgs
                  </span>
                  {thread.total_cost_usd > 0 && (
                    <span className="text-[10px] text-emerald-500/70">
                      ${thread.total_cost_usd < 0.01
                        ? thread.total_cost_usd.toFixed(4)
                        : thread.total_cost_usd.toFixed(2)}
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-600">
                    {timeAgo(thread.updated_at)}
                  </span>
                </div>
              </div>

              {/* Actions — visible on hover */}
              <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0 mt-0.5">
                <button
                  onClick={(e) => { e.stopPropagation(); onPin(thread.id); }}
                  className={`flex size-5 items-center justify-center rounded hover:bg-zinc-700/80 transition-colors cursor-pointer ${
                    thread.pinned ? "text-amber-400" : "text-zinc-500 hover:text-zinc-300"
                  }`}
                  title={thread.pinned ? "Unpin" : "Pin"}
                >
                  <PinIcon className="size-2.5" />
                </button>
                <button
                  onClick={(e) => { e.stopPropagation(); onDelete(thread.id); }}
                  className="flex size-5 items-center justify-center rounded hover:bg-red-500/20 text-zinc-500 hover:text-red-400 transition-colors cursor-pointer"
                  title="Delete"
                >
                  <Trash2Icon className="size-2.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
};
