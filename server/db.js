const { createClient } = require('@supabase/supabase-js');
const logger = require('./logger');
const config = require('./config');

const SUPABASE_URL = config.SUPABASE_URL;
const SUPABASE_SERVICE_KEY = config.SUPABASE_SERVICE_KEY;

let supabase = null;

if (SUPABASE_URL && SUPABASE_SERVICE_KEY) {
  supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
    auth: {
      persistSession: false,
    },
  });
} else {
  logger.warn('Supabase env vars not set; persistence disabled');
}

async function safeInsert(table, payload) {
  if (!supabase) return null;

  const { data, error } = await supabase.from(table).insert(payload).select().single();
  if (error) {
    logger.error(`Supabase insert error for ${table}`, { error, payload });
    return null;
  }
  return data;
}

function classifyPromptCategory(promptText) {
  if (!promptText) return null;
  const lower = promptText.toLowerCase();

  if (lower.includes('code') || lower.includes('bug') || lower.includes('typescript') || lower.includes('python')) {
    return 'coding';
  }
  if (lower.includes('explain') || lower.includes('what is') || lower.includes('define')) {
    return 'factual';
  }
  if (lower.includes('story') || lower.includes('poem') || lower.includes('creative')) {
    return 'creative';
  }
  if (lower.includes('reason') || lower.includes('why') || lower.includes('prove')) {
    return 'reasoning';
  }
  if (lower.includes('summarize') || lower.includes('summary')) {
    return 'summarization';
  }
  if (lower.includes('business') || lower.includes('startup') || lower.includes('marketing')) {
    return 'business';
  }
  if (lower.includes('should i') || lower.includes('advice') || lower.includes('help me decide')) {
    return 'personal_advice';
  }

  return 'other';
}

async function createPromptSession({ userId, messages, metadata }) {
  const promptText =
    messages && Array.isArray(messages)
      ? messages
          .filter(m => m.role === 'user')
          .map(m => m.content)
          .join('\n\n')
      : null;

  const category = classifyPromptCategory(promptText || '');

  return safeInsert('prompts', {
    user_id: userId || null,
    prompt_text: promptText,
    category,
    metadata: metadata || {},
  });
}

async function logModelResponse({ promptId, provider, content, latencyMs, tokens, cost, score }) {
  return safeInsert('model_responses', {
    prompt_id: promptId || null,
    provider,
    content,
    latency_ms: latencyMs,
    tokens,
    estimated_cost: cost,
    score_total: score?.totalScore ?? null,
    score_breakdown: score?.breakdown ?? null,
  });
}

async function getBestProviderForPrompt(promptId) {
  if (!supabase || !promptId) return null;

  const { data, error } = await supabase
    .from('model_responses')
    .select('provider, score_total')
    .eq('prompt_id', promptId)
    .order('score_total', { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    logger.error('Supabase getBestProviderForPrompt error', { error, promptId });
    return null;
  }

  return data?.provider || null;
}

async function logBehaviorEvent({
  sessionId,
  promptId,
  modelClicked,
  timeSpentMs,
  copied,
  userRating,
  firstModelOpened,
  compareModeUsed,
  manualSortChanged,
  regeneratePressed,
  followupGenerated,
  scrollDepthPercent,
  interactionSequence,
  preferenceConflict,
}) {
  return safeInsert('sessions', {
    session_id: sessionId || null,
    prompt_id: promptId || null,
    model_clicked: modelClicked || null,
    time_spent_ms: timeSpentMs ?? null,
    copied: typeof copied === 'boolean' ? copied : null,
    user_rating: userRating ?? null,
    first_model_opened: firstModelOpened || null,
    compare_mode_used: typeof compareModeUsed === 'boolean' ? compareModeUsed : null,
    manual_sort_changed: typeof manualSortChanged === 'boolean' ? manualSortChanged : null,
    regenerate_pressed: typeof regeneratePressed === 'boolean' ? regeneratePressed : null,
    followup_generated: typeof followupGenerated === 'boolean' ? followupGenerated : null,
    scroll_depth_percent: typeof scrollDepthPercent === 'number' ? scrollDepthPercent : null,
    interaction_sequence: interactionSequence || null,
    preference_conflict: typeof preferenceConflict === 'boolean' ? preferenceConflict : null,
  });
}

module.exports = {
  createPromptSession,
  logModelResponse,
  logBehaviorEvent,
  getBestProviderForPrompt,
};


