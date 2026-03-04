const providers = require('./providers');
const logger = require('./logger');
const { createPromptSession, logModelResponse } = require('./db');
const { archivePrompt } = require('./archive');
const { webSearch } = require('./tools/webSearch');
const { decideToolWithAI } = require('./tools/toolRouter');
const {
  loadConversationSummary,
  upsertConversationSummary,
  generateConversationSummary,
} = require('./services/conversationSummary');
const { loadUserMemory, saveUserMemory } = require('./services/userMemory');
const {
  extractUserFacts,
  extractUserFactsWithAI,
  generateUserProfileSummaryWithAI,
} = require('./services/memoryExtractor');
const { saveVectorMemory, searchVectorMemory } = require('./services/vectorMemory');
const { makeCacheKey, getCached, setCached } = require('./services/responseCache');
const { callFastestSuccessful } = require('./services/providerFallback');
const { logToDiscord } = require('./services/discordLogger');
const {
  detectLiveIntent,
  detectWeatherIntent,
  detectInfoIntent,
  applyIndiaContextToSearchQuery,
  formatSearchResults,
  applyIndiaContext,
  prepareHistory,
  isRefusalResponse,
} = require('./lib/orchestratorHelpers');

const PRIMARY_PROVIDER = 'github';
const SEARCH_INJECTION_PREFIX =
  'Use the following verified India-based live search data to answer accurately.\n\n';
const SEARCH_INJECTION_SUFFIX = '\n\nProvide a clean summarized answer.';

function buildMemorySystemMessage(memory) {
  if (!memory || typeof memory !== 'object' || Object.keys(memory).length === 0) return null;

  if (memory.profile_summary) {
    return {
      role: 'system',
      content: `User Profile Summary:\n${memory.profile_summary}\n\nUse this information to personalize your responses, but do not repeat it back unless it is directly relevant.`,
    };
  }

  const lines = ['User profile information:'];

  if (memory.city) lines.push(`Location: ${memory.city}`);
  if (memory.profession) lines.push(`Profession: ${memory.profession}`);
  if (Array.isArray(memory.interests) && memory.interests.length) {
    lines.push(`Interests: ${memory.interests.join(', ')}`);
  }
  if (memory.goals) lines.push(`Goals: ${memory.goals}`);
  if (memory.preferences) lines.push(`Preferences: ${memory.preferences}`);

  return {
    role: 'system',
    content: `${lines.join(
      '\n',
    )}\n\nUse this information to personalize your responses, but do not repeat it back unless it is directly relevant.`,
  };
}

function buildVectorContextSystemMessage(memories = []) {
  if (!Array.isArray(memories) || memories.length === 0) return null;
  const lines = ['Relevant Past User Context:'];
  for (const m of memories.slice(0, 5)) {
    const text = String(m || '').trim();
    if (text) lines.push(`- ${text}`);
  }
  if (lines.length === 1) return null;
  return {
    role: 'system',
    content: `${lines.join('\n')}\n\nUse these as background context if relevant. Do not quote them verbatim.`,
  };
}

/**
 * Call primary model (GitHub) with given messages.
 */
async function callPrimaryModel(messages) {
  if (process.env.MULTI_PROVIDER_FALLBACK === 'true') {
    const timeoutMs = Number(process.env.PROVIDER_TIMEOUT_MS || 6000);
    return await callFastestSuccessful(messages, { timeoutMs });
  }

  const callProvider = providers[PRIMARY_PROVIDER];
  if (!callProvider) {
    logger.error('Primary provider github not registered');
    return null;
  }
  try {
    return await callProvider(messages);
  } catch (error) {
    logger.error('Primary provider call failed', { provider: PRIMARY_PROVIDER, error });
    return null;
  }
}

/**
 * Run Serper search and return formatted string (top 3). India-focused query.
 */
async function smartFallbackSearch(searchQuery) {
  if (!process.env.SERPER_API_KEY) {
    logger.warn('SERPER_API_KEY not set; skipping web search');
    return null;
  }
  const results = await webSearch(searchQuery);
  if (!results || results.length === 0) return null;
  return formatSearchResults(results);
}

async function orchestrate({ messages = [], metadata = {} }) {
  logger.info('Orchestration started', { metadata });

  const promptRecord = await createPromptSession({
    userId: metadata.userId,
    messages,
    metadata,
  });
  const promptId = promptRecord?.id || null;

  const userId = metadata.userId || null;
  const conversationId = metadata.conversationId || null;
  let memory = userId ? await loadUserMemory(userId) : {};
  const conversationSummary =
    conversationId && process.env.CONVERSATION_SUMMARY_ENABLED === 'true'
      ? await loadConversationSummary(conversationId)
      : null;

  // Auto-learn user facts from the latest user message (AI-first, regex fallback).
  const lastUserMessage = [...messages].reverse().find(m => m && m.role === 'user');
  if (lastUserMessage && userId) {
    let facts = {};
    try {
      facts = await extractUserFactsWithAI(lastUserMessage.content || '', {
        providerCall: providers[PRIMARY_PROVIDER],
      });
    } catch (error) {
      logger.warn('AI memory extraction failed; using regex fallback', { error });
      facts = {};
    }

    if (!facts || Object.keys(facts).length === 0) {
      facts = extractUserFacts(lastUserMessage.content || '');
    }

    if (facts && Object.keys(facts).length) {
      await saveUserMemory(userId, facts);

      // Update in-memory copy to avoid an extra DB fetch
      memory = {
        ...memory,
        ...facts,
        interests: Array.isArray(facts.interests)
          ? [...new Set([...(memory.interests || []), ...facts.interests])]
          : memory.interests,
      };

      // Create a compact AI-written summary to keep prompt size small.
      try {
        const summary = await generateUserProfileSummaryWithAI(memory, {
          providerCall: providers[PRIMARY_PROVIDER],
        });
        if (summary) {
          await saveUserMemory(userId, { profile_summary: summary });
          memory.profile_summary = summary;
        }
      } catch (error) {
        logger.warn('AI memory summary generation failed', { error });
      }
    }
  }

  if (userId && process.env.VECTOR_MEMORY_ENABLED === 'true' && lastUserMessage?.content) {
    await saveVectorMemory(userId, String(lastUserMessage.content));
  }

  const trimmedHistory = prepareHistory(messages);
  const rawLastMessage = messages[messages.length - 1]?.content || '';
  const userLastMessage = rawLastMessage.toLowerCase();
  const wordCount = (rawLastMessage || '').trim().split(/\s+/).filter(Boolean).length;

  const isWeather = detectWeatherIntent(rawLastMessage);
  const isInfo = detectInfoIntent(rawLastMessage);
  const isLive = detectLiveIntent(rawLastMessage);
  let shouldForceLiveSearch = isWeather || isInfo || isLive;

  if (process.env.TOOL_ROUTER_ENABLED === 'true' && rawLastMessage) {
    const decision = await decideToolWithAI(rawLastMessage);
    if (decision?.tool === 'web_search') {
      shouldForceLiveSearch = true;
    }
  }

  const indiaSystemContent = applyIndiaContext(isWeather);
  let baseMessages = [{ role: 'system', content: indiaSystemContent }];

  // Inject user memory as a system message for personalization.
  if (userId) {
    const memorySystem = buildMemorySystemMessage(memory);
    if (memorySystem) baseMessages.push(memorySystem);
  }

  if (userId && process.env.VECTOR_MEMORY_ENABLED === 'true') {
    const vectorMemories = await searchVectorMemory(userId, rawLastMessage, { limit: 5 });
    const vectorSystem = buildVectorContextSystemMessage(vectorMemories);
    if (vectorSystem) baseMessages.push(vectorSystem);
  }

  if (conversationSummary) {
    baseMessages.push({
      role: 'system',
      content: `Conversation Summary:\n${conversationSummary}\n\nUse this summary as context for continuity.`,
    });
  }

  baseMessages = [...baseMessages, ...trimmedHistory];

  let finalMessages = baseMessages;
  let searchQuery = applyIndiaContextToSearchQuery(rawLastMessage, isWeather);

  // Cache only non-live queries (no Serper) to avoid serving stale \"latest\" answers.
  const cacheEnabled = process.env.RESPONSE_CACHE_ENABLED === 'true';
  const cacheKey =
    cacheEnabled && !shouldForceLiveSearch ? makeCacheKey({ userId, message: rawLastMessage, mode: 'chat' }) : null;
  const cachedBest = cacheKey ? getCached(cacheKey) : null;
  if (cachedBest?.content) {
    const cached = {
      ...cachedBest,
      provider: cachedBest.provider || 'cache',
      latencyMs: 0,
    };
    await logModelResponse({
      promptId,
      provider: cached.provider,
      content: cached.content,
      latencyMs: cached.latencyMs,
      tokens: cached.tokens?.total ?? null,
      cost: cached.estimatedCost ?? null,
      score: { totalScore: 0, breakdown: { cached: true } },
    });
    return {
      best: cached,
      candidates: [cached],
      scoring_details: { cached: true },
      prompt_id: promptId,
      total_cost: cached.estimatedCost || 0,
    };
  }

  if (shouldForceLiveSearch && wordCount > 2 && process.env.SERPER_API_KEY) {
    const searchText = await smartFallbackSearch(searchQuery);
    if (searchText) {
      finalMessages = [
        ...baseMessages,
        {
          role: 'system',
          content: SEARCH_INJECTION_PREFIX + searchText + SEARCH_INJECTION_SUFFIX,
        },
      ];
    }
  }

  let best = await callPrimaryModel(finalMessages);

  if (best?.content && isRefusalResponse(best.content)) {
    const searchText = await smartFallbackSearch(searchQuery);
    if (searchText) {
      const retryMessages = [
        ...baseMessages,
        {
          role: 'system',
          content: SEARCH_INJECTION_PREFIX + searchText + SEARCH_INJECTION_SUFFIX,
        },
      ];
      const retryBest = await callPrimaryModel(retryMessages);
      if (retryBest?.content) best = retryBest;
    }
  }

  if (!best || !best.content) {
    const fallback = {
      provider: null,
      content: 'AI provider is currently unavailable. Please try again later.',
      latencyMs: null,
      tokens: null,
      estimatedCost: 0,
    };

    archivePrompt(promptId, {
      prompt_id: promptId,
      messages,
      metadata,
      best: fallback,
      candidates: [],
      scoring_details: {},
      total_cost: 0,
      timestamp: new Date().toISOString(),
    });

    return {
      best: fallback,
      candidates: [],
      scoring_details: {},
      prompt_id: promptId,
      total_cost: 0,
    };
  }

  await logModelResponse({
    promptId,
    provider: best.provider,
    content: best.content,
    latencyMs: best.latencyMs,
    tokens: best.tokens?.total ?? null,
    cost: best.estimatedCost ?? null,
    score: { totalScore: 0, breakdown: {} },
  });

  // Async Discord log (fire and forget)
  logToDiscord({
    promptId,
    userId,
    prompt: rawLastMessage,
    answer: best.content,
  }).catch(() => {});

  if (cacheKey && best?.content) {
    setCached(cacheKey, best, 10 * 60 * 1000);
  }

  if (
    conversationId &&
    process.env.CONVERSATION_SUMMARY_ENABLED === 'true' &&
    Array.isArray(messages) &&
    messages.length >= 20 &&
    messages.length % 20 === 0
  ) {
    const nextSummary = await generateConversationSummary(messages, conversationSummary);
    if (nextSummary) await upsertConversationSummary(conversationId, nextSummary);
  }

  archivePrompt(promptId, {
    prompt_id: promptId,
    messages,
    metadata,
    best,
    candidates: [best],
    scoring_details: {},
    total_cost: best.estimatedCost || 0,
    timestamp: new Date().toISOString(),
  });

  return {
    best,
    candidates: [best],
    scoring_details: {},
    prompt_id: promptId,
    total_cost: best.estimatedCost || 0,
  };
}

module.exports = orchestrate;
