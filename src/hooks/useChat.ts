import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Message, ModelResponse, getSessionId } from "@/lib/types";

const CHAT_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/multi-chat`;

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);

  const createConversation = useCallback(async (firstMessage: string) => {
    const sessionId = getSessionId();
    const title = firstMessage.slice(0, 50) + (firstMessage.length > 50 ? "..." : "");
    const { data } = await supabase
      .from("conversations")
      .insert({ title, session_id: sessionId })
      .select()
      .single();
    if (data) setConversationId(data.id);
    return data?.id;
  }, []);

  const trackInteraction = useCallback(
    async (type: string, model?: string, messageId?: string, metadata?: Record<string, Json>) => {
      await supabase.from("user_interactions").insert([{
        conversation_id: conversationId ?? undefined,
        message_id: messageId ?? undefined,
        interaction_type: type,
        model_selected: model ?? undefined,
        session_id: getSessionId(),
        metadata: (metadata || {}) as Json,
      }]);
    },
    [conversationId]
  );

  const sendMessage = useCallback(
    async (input: string) => {
      const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: input };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      let convId = conversationId;
      if (!convId) {
        convId = await createConversation(input);
      }

      // Save user message
      if (convId) {
        await supabase.from("messages").insert({
          conversation_id: convId,
          role: "user",
          content: input,
        });
      }

      try {
        const allMessages = [...messages, userMsg].map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const resp = await fetch(CHAT_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: JSON.stringify({ messages: allMessages }),
        });

        if (!resp.ok) {
          const err = await resp.json();
          throw new Error(err.error || "Failed to get responses");
        }

        const data = await resp.json();
        const responses: ModelResponse[] = data.responses || [];
        const best = responses.find((r: ModelResponse) => r.is_best) || responses[0];

        if (best) {
          const assistantMsg: Message = {
            id: crypto.randomUUID(),
            role: "assistant",
            content: best.content,
            model: best.model,
            modelLabel: best.label,
            modelColor: best.color,
            is_best: true,
            response_time_ms: best.response_time_ms,
            responses,
          };
          setMessages((prev) => [...prev, assistantMsg]);

          // Save all responses
          if (convId) {
            for (const r of responses) {
              await supabase.from("messages").insert({
                conversation_id: convId,
                role: "assistant",
                content: r.content,
                model: r.model,
                is_best: r.is_best || false,
                response_time_ms: r.response_time_ms,
              });
            }
          }
        }
      } catch (e) {
        console.error(e);
        const errorMsg: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: "Sorry, something went wrong. Please try again.",
        };
        setMessages((prev) => [...prev, errorMsg]);
      } finally {
        setIsLoading(false);
      }
    },
    [messages, conversationId, createConversation]
  );

  const clearChat = useCallback(() => {
    setMessages([]);
    setConversationId(null);
  }, []);

  return { messages, isLoading, sendMessage, clearChat, trackInteraction, conversationId };
}
