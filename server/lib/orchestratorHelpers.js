/**
 * Orchestrator helpers: India context, intent detection, search formatting.
 * Future-ready: IP-based city detection, cached weather (5 min), streaming can be added later.
 */

const LIVE_KEYWORDS =
  /today|latest|current|weather|mausam|news|price|stock|live|score|aaj|forecast|temperature/i;

const WEATHER_KEYWORDS = /weather|mausam|forecast|temperature|aaj ka mausam/i;

const REFUSAL_PHRASES = [
  "i don't have real-time access",
  "i cannot access live data",
  "i don't have current information",
  "unable to provide real-time",
  "cannot provide real-time",
  "i'm unable to provide real-time",
  "i am unable to provide real-time",
];

const INDIA_SYSTEM_MESSAGE = `You are an AI assistant serving users in India.
Assume the user is in India. Use currency INR (₹). For weather, default city is Delhi if none specified.
Do NOT provide US/global comparison unless the user explicitly asks. Focus on Indian data only.
Always prioritize Indian locations, Indian data, and Indian context unless the user specifies another country.`;

const WEATHER_FORMAT_INSTRUCTION = `When answering weather, use EXACTLY this format. No long paragraphs. No US cities.

📍 Location: <City, State, India>
🌡 Temperature: <value>°C
☁ Condition: <value>
💨 Wind: <value>
💧 Humidity: <value>

Summary: <1 clean line>`;

const MAX_HISTORY_MESSAGES = 8;
const FALLBACK_MARKER = /ai provider (is )?currently unavailable|unable to provide|please try again later/i;

/**
 * Detect if the user message suggests live/real-time information need.
 */
function detectLiveIntent(text) {
  if (!text || typeof text !== "string") return false;
  return LIVE_KEYWORDS.test(text.toLowerCase());
}

/**
 * Detect if the user is asking specifically for weather.
 */
function detectWeatherIntent(text) {
  if (!text || typeof text !== "string") return false;
  return WEATHER_KEYWORDS.test(text.toLowerCase());
}

/**
 * Detect if the user is asking about a person, factual info, current data, events, results, news.
 * ChatGPT-style browsing intent: who is X, what is X, latest X, etc.
 */
function detectInfoIntent(text) {
  if (!text || typeof text !== "string") return false;
  const lower = text.toLowerCase();
  const patterns = [
    "who is",
    "kaun hai",
    "tell me about",
    "information about",
    "what is",
    "define",
    "latest",
    "current",
    "news",
    "update",
    "price",
    "gdp",
    "rate",
    "result",
    "score",
  ];
  return patterns.some((p) => lower.includes(p));
}

/**
 * Build search query with India context. Default weather city = Delhi.
 */
function applyIndiaContextToSearchQuery(userMessage, isWeather) {
  const trimmed = (userMessage || "").trim();
  if (!trimmed) return "current weather in Delhi, India";

  if (isWeather) {
    // If message looks like generic weather (no clear city), default to Delhi
    const hasCity = /\b(delhi|mumbai|bangalore|chennai|kolkata|hyderabad|pune|ahmedabad|jaipur|lucknow|indore|bhopal|patna|chandigarh|dehradun|shimla|srinagar|goa|kochi|thiruvananthapuram)\b/i.test(
      trimmed
    );
    if (!hasCity) return "current weather in Delhi, India";
    // Otherwise append ", India" if not already there
    if (/,\s*india\s*$/i.test(trimmed)) return trimmed;
    return `${trimmed.trim()}, India`;
  }

  if (/,\s*india\s*$/i.test(trimmed)) return trimmed;
  return `${trimmed} in India`;
}

/**
 * Format search results as readable text (top 3). No raw JSON.
 */
function formatSearchResults(results) {
  if (!Array.isArray(results) || results.length === 0) return "";
  const top = results.slice(0, 3);
  return top
    .map((r) => {
      const title = r.title || "No title";
      const snippet = r.snippet || "";
      const link = r.link || "";
      return `${title}\n${snippet}\nSource: ${link}`;
    })
    .join("\n\n---\n\n");
}

/**
 * Get India context system message. Optionally include weather format instructions.
 */
function applyIndiaContext(includeWeatherFormat = false) {
  let msg = INDIA_SYSTEM_MESSAGE;
  if (includeWeatherFormat) msg += "\n\n" + WEATHER_FORMAT_INSTRUCTION;
  return msg;
}

/**
 * Trim conversation to last N messages and remove assistant fallback messages.
 */
function prepareHistory(messages) {
  if (!Array.isArray(messages)) return [];
  const filtered = messages.filter((m) => {
    if (m.role === "assistant" && m.content && FALLBACK_MARKER.test(m.content)) return false;
    return true;
  });
  if (filtered.length <= MAX_HISTORY_MESSAGES) return filtered;
  return filtered.slice(-MAX_HISTORY_MESSAGES);
}

/**
 * Check if model response is a refusal to provide live data.
 */
function isRefusalResponse(content) {
  if (!content || typeof content !== "string") return false;
  const lower = content.toLowerCase();
  return REFUSAL_PHRASES.some((phrase) => lower.includes(phrase));
}

module.exports = {
  detectLiveIntent,
  detectWeatherIntent,
  detectInfoIntent,
  applyIndiaContextToSearchQuery,
  formatSearchResults,
  applyIndiaContext,
  prepareHistory,
  isRefusalResponse,
  INDIA_SYSTEM_MESSAGE,
  WEATHER_FORMAT_INSTRUCTION,
  MAX_HISTORY_MESSAGES,
};
