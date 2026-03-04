import { useState, useRef, useEffect, useCallback } from "react";
import { Send, Paperclip, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const ACCEPT_ATTACHMENTS =
  "image/jpeg,image/png,application/pdf,text/plain,text/markdown,application/json,text/csv";
const MAX_FILE_SIZE_MB = 10;

interface ChatInputProps {
  onSend: (message: string, files?: File[]) => void;
  isLoading: boolean;
}

interface Particle {
  id: number;
  x: number;
  y: number;
  angle: number;
  speed: number;
  size: number;
}

export function ChatInput({ onSend, isLoading }: ChatInputProps) {
  const [input, setInput] = useState("");
  const [attachments, setAttachments] = useState<File[]>([]);
  const [particles, setParticles] = useState<Particle[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  const burst = useCallback(() => {
    const count = 10;
    const newParticles: Particle[] = Array.from({ length: count }, (_, i) => ({
      id: Date.now() + i,
      x: 0,
      y: 0,
      angle: (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6,
      speed: Math.random() * 30 + 20,
      size: Math.random() * 3 + 2,
    }));
    setParticles(newParticles);
    setTimeout(() => setParticles([]), 600);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => {
      const ok = f.size <= MAX_FILE_SIZE_MB * 1024 * 1024;
      const typeOk =
        f.type === "application/pdf" ||
        f.type.startsWith("image/") ||
        f.type === "text/plain" ||
        f.type === "text/markdown" ||
        f.type === "application/json" ||
        f.type === "text/csv";
      return ok && typeOk;
    });
    setAttachments((prev) => [...prev, ...list].slice(0, 5));
    e.target.value = "";
  };

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const handlePaste = useCallback((e: React.ClipboardEvent) => {
    const dt = e.clipboardData;
    const files = dt.files;
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => {
      const ok = f.size <= MAX_FILE_SIZE_MB * 1024 * 1024;
      const typeOk =
        f.type === "application/pdf" ||
        f.type.startsWith("image/") ||
        f.type === "text/plain" ||
        f.type === "text/markdown" ||
        f.type === "application/json" ||
        f.type === "text/csv";
      return ok && typeOk;
    });
    if (list.length === 0) return;
    e.preventDefault();
    const withNames = list.map((f) => {
      if (f.name) return f;
      const ext = f.type === "application/pdf" ? "pdf" : "png";
      return new File([f], `pasted.${ext}`, { type: f.type });
    });
    setAttachments((prev) => [...prev, ...withNames].slice(0, 5));
  }, []);

  const handleSubmit = () => {
    const hasText = input.trim().length > 0;
    const hasFiles = attachments.length > 0;
    if ((!hasText && !hasFiles) || isLoading) return;
    burst();
    onSend(hasText ? input.trim() : `Attached: ${attachments.map((f) => f.name).join(", ")}`, hasFiles ? attachments : undefined);
    setInput("");
    setAttachments([]);
    if (textareaRef.current) textareaRef.current.style.height = "auto";
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-6">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-panel rounded-2xl p-1"
      >
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPT_ATTACHMENTS}
          multiple
          className="hidden"
          onChange={handleFileChange}
        />
        {attachments.length > 0 && (
          <div className="flex flex-wrap gap-1.5 px-2 pt-1.5">
            {attachments.map((file, i) => (
              <span
                key={`${file.name}-${i}`}
                className="inline-flex items-center gap-1 rounded-lg bg-secondary px-2 py-1 text-xs text-foreground"
              >
                <span className="max-w-[120px] truncate">{file.name}</span>
                <button
                  type="button"
                  onClick={() => removeAttachment(i)}
                  className="rounded p-0.5 hover:bg-muted"
                  aria-label="Remove"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="flex items-end gap-2 p-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            aria-label="Attach file"
          >
            <Paperclip size={18} />
          </button>
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={handlePaste}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit();
              }
            }}
            placeholder="Ask anything — Niva is typing..."
            rows={1}
            className="flex-1 resize-none bg-transparent px-2 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <div className="relative">
            <button
              ref={btnRef}
              onClick={handleSubmit}
              disabled={(!input.trim() && attachments.length === 0) || isLoading}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition-all hover:opacity-90 disabled:opacity-30"
            >
              <Send size={16} />
            </button>

            {/* Particle burst */}
            <AnimatePresence>
              {particles.map((p) => (
                <motion.div
                  key={p.id}
                  className="pointer-events-none absolute rounded-full bg-primary"
                  style={{
                    width: p.size,
                    height: p.size,
                    left: "50%",
                    top: "50%",
                  }}
                  initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
                  animate={{
                    x: Math.cos(p.angle) * p.speed,
                    y: Math.sin(p.angle) * p.speed,
                    opacity: 0,
                    scale: 0.3,
                  }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.5, ease: "easeOut" }}
                />
              ))}
            </AnimatePresence>
          </div>
        </div>
      </motion.div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        Niva is typing smart, personalized answers for you
      </p>
    </div>
  );
}
