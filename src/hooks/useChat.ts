import { useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { Message, ModelResponse, getSessionId } from "@/lib/types";
import { useAuth } from "@/context/AuthContext";

const API_URL = import.meta.env.VITE_API_URL || "";
const CHAT_URL = `${API_URL}/chat`;
const CHAT_STREAM_URL = `${API_URL}/chat/stream`;
const ANALYZE_IMAGE_URL = `${API_URL}/analyze/image`;
const ANALYZE_PDF_URL = `${API_URL}/analyze/pdf`;
const ANALYZE_FILE_URL = `${API_URL}/analyze/file`;

export function useChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const { userId } = useAuth();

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
    async (input: string, files?: File[]) => {
      const userMsg: Message = { id: crypto.randomUUID(), role: "user", content: input };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      let convId = conversationId;
      if (!convId) {
        convId = await createConversation(input || "Attachment");
      }

      const userIdLocal = localStorage.getItem("niva_user_id") || undefined;
      const effectiveUserId = userId || userIdLocal;

      if (convId) {
        await supabase.from("messages").insert({
          conversation_id: convId,
          role: "user",
          content: input,
        });
        await supabase
          .from("conversations")
          .update({ updated_at: new Date().toISOString() })
          .eq("id", convId);
      }

      try {
        if (files?.length) {
          for (const file of files) {
            const isPdf = file.type === "application/pdf";
            const isImage = file.type.startsWith("image/");
            const url = isPdf ? ANALYZE_PDF_URL : isImage ? ANALYZE_IMAGE_URL : ANALYZE_FILE_URL;
            const form = new FormData();
            form.append("file", file);
            if (effectiveUserId) form.append("user_id", effectiveUserId);
            if (input.trim()) form.append("question", input.trim());

            const resp = await fetch(url, {
              method: "POST",
              body: form,
            });

            if (!resp.ok) {
              const err = await resp.json().catch(() => ({}));
              throw new Error(err.error || "Analysis failed");
            }

            const data = await resp.json();
            const content = data?.best?.content ?? "Analysis unavailable for this file.";
            const fileContent = `**${file.name}**\n\n${content}`;
            setMessages((prev) => [
              ...prev,
              { id: crypto.randomUUID(), role: "assistant", content: fileContent },
            ]);
            if (convId) {
              await supabase.from("messages").insert({
                conversation_id: convId,
                role: "assistant",
                content: fileContent,
              });
              await supabase
                .from("conversations")
                .update({ updated_at: new Date().toISOString() })
                .eq("id", convId);
            }
          }
        }

        // If user attached files, treat the text as the file question (handled above).
        if (input.trim() && !files?.length) {
          const allMessages = [...messages, userMsg].map((m) => ({
            role: m.role,
            content: m.content,
          }));

          const assistantId = crypto.randomUUID();
          setMessages((prev) => [
            ...prev,
            { id: assistantId, role: "assistant", content: "" },
          ]);

          const resp = await fetch(CHAT_STREAM_URL, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              messages: allMessages,
              metadata: { userId: effectiveUserId, conversationId: convId },
            }),
          });

          const persistAssistant = async (content: string) => {
            if (!convId) return;
            await supabase.from("messages").insert({
              conversation_id: convId,
              role: "assistant",
              content,
            });
            await supabase
              .from("conversations")
              .update({ updated_at: new Date().toISOString() })
              .eq("id", convId);
          };

          // If streaming is unavailable, fall back to the normal endpoint.
          if (!resp.ok || !resp.body) {
            const fallbackResp = await fetch(CHAT_URL, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                messages: allMessages,
                metadata: { userId: effectiveUserId, conversationId: convId },
              }),
            });

            if (!fallbackResp.ok) {
              const err = await fallbackResp.json().catch(() => ({}));
              throw new Error(err.error || "Failed to get responses");
            }

            const data = await fallbackResp.json();
            const aiContent =
              data?.best?.content ?? "AI providers are currently unavailable.";

            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: aiContent } : m))
            );
            await persistAssistant(aiContent);
          } else {
            const reader = resp.body.getReader();
            const decoder = new TextDecoder();
            let buf = "";
            let content = "";

            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buf += decoder.decode(value, { stream: true });

              let idx: number;
              // eslint-disable-next-line no-cond-assign
              while ((idx = buf.indexOf("\n\n")) !== -1) {
                const frame = buf.slice(0, idx);
                buf = buf.slice(idx + 2);

                const lines = frame.split("\n");
                let event = "message";
                const dataLines: string[] = [];
                for (const line of lines) {
                  if (line.startsWith("event:")) event = line.slice(6).trim();
                  else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
                }
                const data = dataLines.join("\n");

                if (event === "token") {
                  content += data;
                  setMessages((prev) =>
                    prev.map((m) => (m.id === assistantId ? { ...m, content } : m))
                  );
                } else if (event === "error") {
                  throw new Error(data || "Streaming failed");
                }
              }
            }

            await persistAssistant(content);
          }
        }
      } catch (e) {
        console.error(e);
        const message =
          e instanceof Error && e.message
            ? e.message
            : "Sorry, something went wrong. Please try again.";
        const errorMsg: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: message,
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

  const loadConversation = useCallback(async (id: string) => {
    const { data: rows } = await supabase
      .from("messages")
      .select("id, role, content, model, is_best, response_time_ms")
      .eq("conversation_id", id)
      .order("created_at", { ascending: true });
    if (!rows?.length) {
      setMessages([]);
      setConversationId(id);
      return;
    }
    const loaded: Message[] = rows.map((r) => ({
      id: r.id,
      role: r.role as "user" | "assistant",
      content: r.content,
      model: r.model ?? undefined,
      is_best: r.is_best ?? undefined,
      response_time_ms: r.response_time_ms ?? undefined,
    }));
    setMessages(loaded);
    setConversationId(id);
  }, []);

  return { messages, isLoading, sendMessage, clearChat, loadConversation, trackInteraction, conversationId };
}
