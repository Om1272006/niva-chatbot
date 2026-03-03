import { serve } from "https://deno.land/std@0.168.0/http/server.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const MODELS = [
  { id: "openai/gpt-5", label: "GPT-5", color: "gpt" },
  { id: "google/gemini-2.5-pro", label: "Gemini Pro", color: "gemini-pro" },
  { id: "google/gemini-3-flash-preview", label: "Gemini Flash", color: "gemini" },
  { id: "openai/gpt-5-mini", label: "GPT-5 Mini", color: "gpt-mini" },
];

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { messages } = await req.json();
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) throw new Error("LOVABLE_API_KEY is not configured");

    const startTime = Date.now();

    // Query all models in parallel
    const results = await Promise.allSettled(
      MODELS.map(async (model) => {
        const modelStart = Date.now();
        const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: model.id,
            messages: [
              { role: "system", content: "You are a helpful AI assistant. Be clear, concise, and informative." },
              ...messages,
            ],
          }),
        });

        if (!response.ok) {
          if (response.status === 429) throw new Error("Rate limited");
          if (response.status === 402) throw new Error("Payment required");
          throw new Error(`Model ${model.id} failed: ${response.status}`);
        }

        const data = await response.json();
        const responseTime = Date.now() - modelStart;

        return {
          model: model.id,
          label: model.label,
          color: model.color,
          content: data.choices?.[0]?.message?.content || "No response",
          response_time_ms: responseTime,
        };
      })
    );

    const responses = results
      .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
      .map((r) => r.value);

    // Pick "best" - fastest successful response with decent length
    if (responses.length > 0) {
      // Score: prefer longer, faster responses
      const scored = responses.map((r) => ({
        ...r,
        score: r.content.length / Math.max(r.response_time_ms, 1),
      }));
      scored.sort((a, b) => b.score - a.score);
      scored[0].is_best = true;
    }

    return new Response(JSON.stringify({ responses, total_time_ms: Date.now() - startTime }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("multi-chat error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
