import { useState, useRef, useEffect } from "react";
import { Badge, Button, Input, Card, Empty } from "@/components";
import { useHistory, usePromoAccess } from "@/hooks";
import { PageLayout } from "@/layouts";
import { updateConversation } from "@/lib/api";
import {
  MessageCircleIcon,
  Search,
  PlayIcon,
  PauseCircleIcon,
  PencilIcon,
  CheckIcon,
  KeyRound,
  Loader2,
} from "lucide-react";
import moment from "moment";
import { useNavigate } from "react-router-dom";
import { useSession } from "@/contexts/session.context";

const Chats = () => {
  const { hasAccess, loading: promoLoading } = usePromoAccess();
  const conversations = useHistory({ enabled: hasAccess });
  const navigate = useNavigate();
  const { sessions, resumeSession } = useSession();

  // Inline rename state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");
  const editRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editingId && editRef.current) {
      editRef.current.focus();
      editRef.current.select();
    }
  }, [editingId]);

  const startEdit = (id: string, title: string) => {
    setEditingId(id);
    setEditValue(title);
  };

  const commitEdit = async () => {
    if (editingId && editValue.trim()) {
      try {
        await updateConversation(editingId, { title: editValue.trim() });
        // Update local state
        conversations.loadConversations();
      } catch (err) {
        console.error("Failed to rename conversation:", err);
      }
    }
    setEditingId(null);
  };

  // Build a map: conversationId → session (paused or in-progress)
  const sessionByConvId = new Map(
    sessions
      .filter((s) => s.conversationId && (s.status === "paused" || s.status === "in-progress"))
      .map((s) => [s.conversationId, s])
  );

  const handleResume = (sessionId: string) => {
    resumeSession(sessionId);
    // Navigate overlay
    (async () => {
      try {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke("open_overlay");
      } catch {
        navigate("/overlay");
      }
    })();
  };

  if (promoLoading) {
    return (
      <PageLayout
        title="All conversations"
        description="View all your conversations"
      >
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Checking promo access...
        </div>
      </PageLayout>
    );
  }

  if (!hasAccess) {
    return (
      <PageLayout
        title="All conversations"
        description="View all your conversations"
      >
        <div className="flex flex-col items-center gap-4 py-12">
          <Empty
            icon={KeyRound}
            title="Promo access required"
            description="Redeem a promo code in Settings to view chat history."
          />
          <Button variant="outline" onClick={() => navigate("/settings")}
          >
            Open Settings
          </Button>
        </div>
      </PageLayout>
    );
  }

  // Group conversations by date
  const groupedConversations = conversations.conversations.reduce(
    (acc, doc) => {
      const dateKey = moment(doc.updated_at || doc.created_at).format("YYYY-MM-DD");
      if (!acc[dateKey]) {
        acc[dateKey] = [];
      }
      acc[dateKey].push(doc);
      return acc;
    },
    {} as Record<string, typeof conversations.conversations>
  );

  // Sort dates in descending order (most recent first)
  const sortedDates = Object.keys(groupedConversations).sort((a, b) =>
    moment(b).diff(moment(a))
  );

  return (
    <PageLayout
      title="All conversations"
      description="View all your conversations"
    >
      <>
        {conversations.conversations.length === 0 ? (
          <Empty
            isLoading={conversations.isLoading}
            icon={MessageCircleIcon}
            title="No conversations found"
            description="Start a new conversation to get started"
          />
        ) : (
          <div className="flex flex-col gap-6 pb-8">
            <div className="relative mb-4 w-1/3">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                type="text"
                placeholder="Search conversations..."
                className="pl-9 focus-visible:ring-0 focus-visible:ring-offset-0"
                value={conversations.searchQuery}
                onChange={(e) => conversations.searchConversations(e.target.value)}
              />
            </div>
            {sortedDates
              .filter((dateKey) =>
                conversations?.searchQuery?.length === 0
                  ? true
                  : groupedConversations?.[dateKey]?.some((doc) =>
                      doc?.title
                        .toLowerCase()
                        .includes(conversations?.searchQuery?.toLowerCase() || "")
                    )
              )
              .map((dateKey) => (
                <div key={dateKey} className="flex flex-col gap-3">
                  <p className="text-xs text-muted-foreground select-none font-medium">
                    {moment(dateKey).format("ddd, MMM D")}
                  </p>
                  <div className="grid grid-cols-1 gap-3">
                    {groupedConversations[dateKey].map((doc) => {
                      const linkedSession = sessionByConvId.get(doc.id);
                      const isPaused = linkedSession?.status === "paused";
                      const isActive = linkedSession?.status === "in-progress";

                      return (
                        <Card
                          key={doc.id}
                          className={`shadow-none select-none p-4 gap-0 group/chat relative transition-all cursor-pointer ${
                            isPaused
                              ? "bg-amber-500/5! dark:bg-amber-500/10! hover:border-amber-500/50! border-amber-500/30!"
                              : isActive
                                ? "bg-green-500/5! dark:bg-green-500/10! hover:border-green-500/50! border-green-500/30!"
                                : "bg-black/5! dark:bg-white/5! hover:border-primary/50!"
                          }`}
                          onClick={() => {
                            if (editingId !== doc.id) navigate(`/chats/view/${doc.id}`);
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2 min-w-0 flex-1 mr-2">
                              {isPaused && <PauseCircleIcon className="size-4 text-amber-500 shrink-0" />}
                              {isActive && <div className="size-2 rounded-full bg-green-500 shrink-0 animate-pulse" />}
                              {editingId === doc.id ? (
                                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                  <input
                                    ref={editRef}
                                    className="text-sm font-medium bg-transparent border-b border-primary/50 outline-none px-0 py-0 w-48"
                                    value={editValue}
                                    title="Rename conversation"
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === "Enter") commitEdit();
                                      if (e.key === "Escape") setEditingId(null);
                                    }}
                                    onBlur={commitEdit}
                                  />
                                  <button
                                    onClick={commitEdit}
                                    className="text-primary hover:text-primary/80 cursor-pointer"
                                    title="Confirm rename"
                                  >
                                    <CheckIcon className="size-3" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <p className="line-clamp-1 text-sm">
                                    {doc.title}
                                  </p>
                                  <button
                                    onClick={(e) => { e.stopPropagation(); startEdit(doc.id, doc.title); }}
                                    className="text-muted-foreground hover:text-foreground transition-colors opacity-0 group-hover/chat:opacity-100 cursor-pointer shrink-0"
                                    title="Rename conversation"
                                  >
                                    <PencilIcon className="size-3" />
                                  </button>
                                </>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {isPaused && (
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleResume(linkedSession!.id); }}
                                  className="flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-md bg-amber-500 text-white hover:bg-amber-600 transition-colors cursor-pointer mr-1"
                                >
                                  <PlayIcon className="size-3" />
                                  Resume
                                </button>
                              )}
                              {isActive && (
                                <Badge className="text-[10px] bg-green-500/15 text-green-600 border-green-500/30 mr-1">
                                  Live
                                </Badge>
                              )}
                              <Badge variant="outline" className="text-xs">
                                {doc.message_count || 0} {(doc.message_count || 0) === 1 ? "message" : "messages"}
                              </Badge>
                              <Badge variant="outline" className="text-xs">
                                {moment(doc.updated_at || doc.created_at).format("hh:mm A")}
                              </Badge>
                              {doc.total_cost_usd > 0 && (
                                <Badge variant="outline" className="text-xs">
                                  ${doc.total_cost_usd.toFixed(4)}
                                </Badge>
                              )}
                            </div>
                          </div>
                        </Card>
                      );
                    })}
                  </div>
                </div>
              ))}

            {conversations.hasMore && (
              <div className="flex justify-center pt-2">
                <button
                  className="text-xs px-3 py-1.5 rounded border border-border text-muted-foreground hover:text-foreground hover:border-primary/50 transition-colors cursor-pointer disabled:opacity-60"
                  onClick={() => conversations.loadMoreConversations()}
                  disabled={conversations.isLoadingMore}
                >
                  {conversations.isLoadingMore ? "Loading..." : "Load more conversations"}
                </button>
              </div>
            )}
          </div>
        )}
      </>
    </PageLayout>
  );
};

export default Chats;
