import { motion } from "framer-motion";
import { Sparkles, Zap, BarChart3 } from "lucide-react";

interface WelcomeScreenProps {
  onSuggestion: (text: string) => void;
}

const suggestions = [
  "Explain quantum computing in simple terms",
  "Write a Python function to sort a list",
  "What are the pros and cons of React vs Vue?",
  "Help me draft a professional email",
];

export function WelcomeScreen({ onSuggestion }: WelcomeScreenProps) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4">
      <motion.div
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
        className="relative text-center"
      >
        {/* Nebula glow */}
        <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/4 pointer-events-none">
          <motion.div
            className="h-40 w-72 rounded-full blur-[80px]"
            style={{ background: "radial-gradient(ellipse, hsl(217 91% 60% / 0.35), hsl(199 89% 48% / 0.2), transparent 70%)" }}
            animate={{ scale: [1, 1.15, 1], opacity: [0.6, 1, 0.6] }}
            transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.div
            className="absolute inset-0 h-40 w-72 rounded-full blur-[60px]"
            style={{ background: "radial-gradient(ellipse, hsl(270 70% 62% / 0.2), transparent 70%)" }}
            animate={{ scale: [1.1, 1, 1.1], opacity: [0.4, 0.8, 0.4] }}
            transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: 1 }}
          />
        </div>

        <h1 className="relative text-4xl font-bold text-gradient-primary mb-2">Niva AI</h1>
        <p className="text-muted-foreground text-sm mb-8">
          One prompt, multiple AI models — see which gives the best answer
        </p>

        <div className="mb-8 flex items-center justify-center gap-6">
          {[
            { icon: Sparkles, label: "Multi-Model" },
            { icon: Zap, label: "Side-by-Side" },
            { icon: BarChart3, label: "Smart Ranking" },
          ].map(({ icon: Icon, label }) => (
            <div key={label} className="flex flex-col items-center gap-1">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-secondary">
                <Icon size={18} className="text-primary" />
              </div>
              <span className="text-xs text-muted-foreground">{label}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 max-w-md">
          {suggestions.map((s) => (
            <motion.button
              key={s}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={() => onSuggestion(s)}
              className="glass-panel rounded-xl px-3 py-2.5 text-left text-xs text-secondary-foreground transition-colors hover:border-primary/30"
            >
              {s}
            </motion.button>
          ))}
        </div>
      </motion.div>
    </div>
  );
}
