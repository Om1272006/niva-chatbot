import { useState } from "react";
import { Message, ModelResponse } from "@/lib/types";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Clock, ChevronDown, ChevronUp, Copy, Sparkles } from "lucide-react";

interface MessageBubbleProps {
  message: Message;
  onTrackInteraction?: (type: string, model?: string) => void;
}

const modelColorMap: Record<string, string> = {
  gpt: "bg-model-gpt/15 text-model-gpt border-model-gpt/30",
  gemini: "bg-model-gemini/15 text-model-gemini border-model-gemini/30",
  "gemini-pro": "bg-model-gemini-pro/15 text-model-gemini-pro border-model-gemini-pro/30",
  "gpt-mini": "bg-model-gpt-mini/15 text-model-gpt-mini border-model-gpt-mini/30",
};

export function MessageBubble({ message, onTrackInteraction }: MessageBubbleProps) {
  const [showAll, setShowAll] = useState(false);
  const [copied, setCopied] = useState(false);

  if (message.role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="flex justify-end"
      >
        <div className="max-w-[70%] rounded-2xl rounded-br-md bg-primary px-4 py-3 text-sm text-primary-foreground">
          {message.content}
        </div>
      </motion.div>
    );
  }

  const handleCopy = (content: string) => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    onTrackInteraction?.("copy", message.model);
  };

  const handleToggleAll = () => {
    setShowAll(!showAll);
    if (!showAll) onTrackInteraction?.("switch_tab", message.model);
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col gap-2"
    >
      {/* Best response */}
      <div className="max-w-[85%]">
        {message.modelLabel && (
          <div className="mb-1 flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
                modelColorMap[message.modelColor || "gpt"]
              }`}
            >
              <Sparkles size={10} />
              {message.modelLabel}
              {message.is_best && " · Best"}
            </span>
            {message.response_time_ms && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock size={10} />
                {(message.response_time_ms / 1000).toFixed(1)}s
              </span>
            )}
          </div>
        )}

        <div className="glass-panel rounded-2xl rounded-tl-md px-4 py-3">
          <div className="prose prose-sm prose-invert max-w-none text-sm text-foreground prose-pre:bg-zinc-900/80 prose-pre:border prose-pre:border-border prose-pre:rounded-lg prose-pre:p-4 prose-code:before:content-none prose-code:after:content-none prose-code:bg-zinc-800/80 prose-code:px-1 prose-code:py-0.5 prose-code:rounded">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.content}</ReactMarkdown>
          </div>

          <div className="mt-2 flex items-center gap-2 border-t border-border pt-2">
            <button
              onClick={() => handleCopy(message.content)}
              className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? "Copied" : "Copy"}
            </button>

            {message.responses && message.responses.length > 1 && (
              <button
                onClick={handleToggleAll}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
              >
                {showAll ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                {showAll ? "Hide" : `View all ${message.responses.length} responses`}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* All responses */}
      <AnimatePresence>
        {showAll && message.responses && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="ml-4 flex flex-col gap-2 overflow-hidden"
          >
            {message.responses
              .filter((r) => !r.is_best)
              .map((r, i) => (
                <OtherResponse key={i} response={r} onCopy={handleCopy} />
              ))}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

function OtherResponse({ response, onCopy }: { response: ModelResponse; onCopy: (c: string) => void }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="glass-panel rounded-xl px-3 py-2">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-center justify-between"
      >
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium ${
            modelColorMap[response.color]
          }`}
        >
          {response.label}
        </span>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 text-xs text-muted-foreground">
            <Clock size={10} />
            {(response.response_time_ms / 1000).toFixed(1)}s
          </span>
          {expanded ? <ChevronUp size={12} className="text-muted-foreground" /> : <ChevronDown size={12} className="text-muted-foreground" />}
        </div>
      </button>
      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-2 overflow-hidden"
          >
            <div className="prose prose-sm prose-invert max-w-none text-sm text-foreground prose-pre:bg-zinc-900/80 prose-pre:rounded-lg">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{response.content}</ReactMarkdown>
            </div>
            <button
              onClick={() => onCopy(response.content)}
              className="mt-2 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              <Copy size={12} /> Copy
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
