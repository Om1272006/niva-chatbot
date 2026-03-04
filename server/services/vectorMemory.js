const { createClient } = require('@supabase/supabase-js');
const OpenAI = require('openai');
const config = require('../config');
const logger = require('../logger');

const supabase =
  config.SUPABASE_URL && config.SUPABASE_SERVICE_KEY
    ? createClient(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY, {
        auth: { persistSession: false },
      })
    : null;

const openai = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
  timeout: Number(process.env.OPENAI_EMBEDDINGS_TIMEOUT_MS || 8000),
});

const KEYWORDS = [
  'project',
  'startup',
  'building',
  'learning',
  'goal',
  'plan',
  'prefer',
  'research',
];

function wordCount(text) {
  return String(text || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function shouldStoreVectorMemory(text) {
  const wc = wordCount(text);
  if (wc > 25) return true;
  const lower = String(text || '').toLowerCase();
  return KEYWORDS.some(k => lower.includes(k));
}

async function embedText(text) {
  if (!config.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is not set');
  const model = process.env.OPENAI_EMBEDDINGS_MODEL || 'text-embedding-3-small';

  const resp = await openai.embeddings.create({
    model,
    input: text,
  });

  const embedding = resp?.data?.[0]?.embedding;
  if (!Array.isArray(embedding) || embedding.length === 0) {
    throw new Error('Embedding generation failed');
  }
  return embedding;
}

async function saveVectorMemory(userId, text) {
  if (!supabase || !userId) return;
  if (!text || typeof text !== 'string') return;
  if (!shouldStoreVectorMemory(text)) return;

  const content = text.trim().slice(0, 4000);

  try {
    const embedding = await embedText(content);
    const { error } = await supabase.from('user_vector_memory').insert({
      user_id: userId,
      content,
      embedding,
    });
    if (error) logger.warn('saveVectorMemory insert failed', { error });
  } catch (error) {
    logger.warn('saveVectorMemory failed', { error: error?.message || error });
  }
}

async function searchVectorMemory(userId, query, { limit = 5 } = {}) {
  if (!supabase || !userId) return [];
  if (!query || typeof query !== 'string') return [];

  try {
    const embedding = await embedText(query.trim().slice(0, 2000));
    const { data, error } = await supabase.rpc('match_user_vector_memory', {
      p_user_id: userId,
      p_embedding: embedding,
      p_limit: limit,
    });
    if (error) {
      logger.warn('searchVectorMemory rpc failed', { error });
      return [];
    }
    return (data || []).map(r => r.content).filter(Boolean).slice(0, limit);
  } catch (error) {
    logger.warn('searchVectorMemory failed', { error: error?.message || error });
    return [];
  }
}

module.exports = {
  shouldStoreVectorMemory,
  saveVectorMemory,
  searchVectorMemory,
};

