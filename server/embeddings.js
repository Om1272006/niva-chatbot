const OpenAI = require('openai');
const logger = require('./logger');
const config = require('./config');

const client = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
});

const cache = new Map();

function keyFor(text) {
  return text || '';
}

async function getEmbedding(text) {
  const key = keyFor(text);
  if (cache.has(key)) {
    return cache.get(key);
  }

  if (!text || !text.trim()) {
    const empty = [];
    cache.set(key, empty);
    return empty;
  }

  try {
    const response = await client.embeddings.create({
      model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
      input: text,
    });

    const embedding = response.data[0]?.embedding || [];
    cache.set(key, embedding);
    return embedding;
  } catch (error) {
    logger.error('Embedding generation failed', { error });
    return [];
  }
}

function cosineSimilarity(a, b) {
  if (!a.length || !b.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (!normA || !normB) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

module.exports = {
  getEmbedding,
  cosineSimilarity,
};

