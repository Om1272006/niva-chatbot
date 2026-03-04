import { useState, useEffect, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Conversation, getSessionId } from "@/lib/types";
import { Plus, MessageSquare, Trash2, BarChart3, Settings } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";

interface SidebarProps {
  onNewChat: () => void;
  currentConversationId: string | null;
  onSelectConversation: (id: string) => void;
}

export function Sidebar({ onNewChat, currentConversationId, onSelectConversation }: SidebarProps) {
  const [conversations, setConversations] = useState<Conversation[]>([]);

  const fetchConversations = useCallback(async () => {
    const { data } = await supabase
      .from("conversations")
      .select("*")
      .eq("session_id", getSessionId())
      .order("updated_at", { ascending: false });
    if (data) setConversations(data as Conversation[]);
  }, []);

  useEffect(() => {
    fetchConversations();
  }, [currentConversationId, fetchConversations]);

  const deleteConversation = async (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const API_URL = import.meta.env.VITE_API_URL || "";
    await fetch(`${API_URL}/conversations/${id}`, { method: "DELETE" });
    if (currentConversationId === id) onNewChat();
    await fetchConversations();
  };

  return (
    <div className="flex h-full w-64 flex-col bg-sidebar">
      <div className="p-3">
        <button
          onClick={onNewChat}
          className="flex w-full items-center gap-2 rounded-lg border border-border px-3 py-2.5 text-sm font-medium text-sidebar-foreground transition-colors hover:bg-sidebar-accent"
        >
          <Plus size={16} />
          New Chat
        </button>
      </div>

      <div className="flex-1 overflow-y-auto scrollbar-thin px-2">
        <p className="px-2 py-1.5 text-xs font-medium text-muted-foreground">Recent</p>
        <AnimatePresence>
          {conversations.map((conv) => (
            <motion.div
              key={conv.id}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0 }}
              className="group flex w-full items-center gap-1 rounded-lg text-left text-sm transition-colors"
            >
              <button
                onClick={() => onSelectConversation(conv.id)}
                className={`flex flex-1 min-w-0 items-center gap-2 rounded-lg px-2 py-2 ${
                  conv.id === currentConversationId
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/50"
                }`}
              >
                <MessageSquare size={14} className="shrink-0 text-muted-foreground" />
                <span className="truncate">{conv.title || "New chat"}</span>
              </button>
              <button
                onClick={(e) => deleteConversation(e, conv.id)}
                className="rounded p-1.5 text-muted-foreground opacity-0 hover:bg-destructive/20 hover:text-destructive group-hover:opacity-100"
                aria-label="Delete chat"
              >
                <Trash2 size={14} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      <div className="border-t border-sidebar-border p-3 space-y-2">
        <Link
          to="/analytics"
          className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-sm text-sidebar-foreground transition-colors hover:bg-sidebar-accent/50"
        >
          <BarChart3 size={14} className="text-primary" />
          <span>Analytics</span>
        </Link>
      </div>

      {/* User profile section */}
      <div className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3 rounded-xl bg-sidebar-accent/40 px-3 py-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-avatar-user text-sm font-bold text-background">
            OM
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-sidebar-accent-foreground">Om Mishra</p>
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-status-online" />
              Online
            </p>
          </div>
          <Link to="/auth" className="rounded-md p-1 text-muted-foreground hover:text-foreground transition-colors">
            <Settings size={14} />
          </Link>
        </div>
      </div>
    </div>
  );
}
