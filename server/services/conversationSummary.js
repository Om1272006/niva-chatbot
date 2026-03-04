const { createClient } = require('@supabase/supabase-js');
const providers = require('../providers');
const config = require('../config');
const logger = require('../logger');

const supabase =
  config.SUPABASE_URL && config.SUPABASE_SERVICE_KEY
    ? createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY, {
        auth: { persistSession: false },
      })
    : null;

async function loadConversationSummary(conversationId) {
  if (!supabase || !conversationId) return null;
  const { data, error } = await supabase
    .from('conversation_summaries')
    .select('summary')
    .eq('conversation_id', conversationId)
    .maybeSingle();
  if (error) {
    logger.warn('loadConversationSummary failed', { error });
    return null;
  }
  return data?.summary || null;
}

async function upsertConversationSummary(conversationId, summary) {
  if (!supabase || !conversationId || !summary) return;
  const payload = {
    conversation_id: conversationId,
    summary,
    updated_at: new Date().toISOString(),
  };
  const { error } = await supabase
    .from('conversation_summaries')
    .upsert(payload, { onConflict: 'conversation_id' });
  if (error) logger.warn('upsertConversationSummary failed', { error });
}

function formatMessagesForSummary(messages = []) {
  return (messages || [])
    .filter(m => m && typeof m.role === 'string' && typeof m.content === 'string')
    .slice(-20)
    .map(m => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');
}

async function generateConversationSummary(messages, previousSummary = null) {
  const call = providers.github;
  if (typeof call !== 'function') return null;

  const system = `You are a conversation summarizer.\n\nWrite a concise summary of the conversation so far.\n\nRules:\n- Keep it under 12 bullet points.\n- Preserve user preferences, goals, constraints, and decisions.\n- Do NOT invent details.\n- Output plain text only.`;

  const user = `Previous summary (if any):\n${previousSummary || '(none)'}\n\nRecent messages:\n${formatMessagesForSummary(
    messages,
  )}\n\nReturn the updated summary.`;

  try {
    const resp = await call(
      [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
      { temperature: 0.2, max_tokens: 220, timeoutMs: 8000 },
    );
    const text = String(resp?.content || '').trim();
    return text || null;
  } catch (error) {
    logger.warn('generateConversationSummary failed', { error });
    return null;
  }
}

module.exports = {
  loadConversationSummary,
  upsertConversationSummary,
  generateConversationSummary,
};

