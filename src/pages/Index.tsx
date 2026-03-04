import { useRef, useEffect, useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import { ChatInput } from "@/components/ChatInput";
import { MessageBubble } from "@/components/MessageBubble";
import { TypingIndicator } from "@/components/TypingIndicator";
import { WelcomeScreen } from "@/components/WelcomeScreen";
import { StarField } from "@/components/StarField";
import { useChat } from "@/hooks/useChat";
import { Menu, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSwipe } from "@/hooks/use-swipe";

const Index = () => {
  const { messages, isLoading, sendMessage, clearChat, loadConversation, trackInteraction, conversationId } = useChat();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const isMobile = useIsMobile();

  const swipeHandlers = useSwipe({
    onSwipeRight: () => { if (isMobile && !sidebarOpen) setSidebarOpen(true); },
    onSwipeLeft: () => { if (isMobile && sidebarOpen) setSidebarOpen(false); },
    threshold: 60,
  });

  useEffect(() => {
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isLoading]);

  return (
    <div className="relative flex h-screen overflow-hidden bg-background" {...swipeHandlers}>
      <StarField />

      {/* Mobile overlay */}
      <AnimatePresence>
        {isMobile && sidebarOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 bg-background/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      {isMobile ? (
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="fixed inset-y-0 left-0 z-40 w-64 border-r border-border"
            >
              <Sidebar
                onNewChat={() => { clearChat(); if (isMobile) setSidebarOpen(false); }}
                currentConversationId={conversationId}
                onSelectConversation={(id) => { loadConversation(id); if (isMobile) setSidebarOpen(false); }}
              />
            </motion.div>
          )}
        </AnimatePresence>
      ) : (
        <div
          className={`${
            sidebarOpen ? "w-64" : "w-0"
          } shrink-0 overflow-hidden transition-all duration-300 border-r border-border relative z-10`}
        >
          <Sidebar
            onNewChat={clearChat}
            currentConversationId={conversationId}
            onSelectConversation={loadConversation}
          />
        </div>
      )}

      {/* Main */}
      <div className="flex flex-1 flex-col relative z-10">
        {/* Header */}
        <div className="flex items-center gap-3 border-b border-border px-4 py-3">
          <button
            onClick={() => setSidebarOpen(!sidebarOpen)}
            className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
          >
            {sidebarOpen && !isMobile ? <X size={18} /> : <Menu size={18} />}
          </button>
          <h2 className="text-sm font-medium text-foreground">Niva AI</h2>
          <div className="ml-auto flex items-center gap-1.5">
            <div className="h-1.5 w-1.5 rounded-full bg-primary" />
            <span className="text-xs text-muted-foreground">4 models active</span>
          </div>
        </div>

        {/* Content with transitions */}
        <AnimatePresence mode="wait">
          {messages.length === 0 ? (
            <motion.div
              key="welcome"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96, y: -20 }}
              transition={{ duration: 0.35, ease: "easeInOut" }}
              className="flex flex-1 overflow-hidden"
            >
              <WelcomeScreen onSuggestion={sendMessage} />
            </motion.div>
          ) : (
            <motion.div
              key="chat"
              initial={{ opacity: 0, y: 30 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 30 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="flex-1 overflow-y-auto scrollbar-thin px-4 py-6"
            >
              <div className="mx-auto max-w-3xl space-y-6">
                {messages.map((msg) => (
                  <MessageBubble
                    key={msg.id}
                    message={msg}
                    onTrackInteraction={(type, model) => trackInteraction(type, model)}
                  />
                ))}
                {isLoading && <TypingIndicator />}
                <div ref={messagesEndRef} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input */}
        <ChatInput onSend={sendMessage} isLoading={isLoading} />
      </div>
    </div>
  );
};

export default Index;
