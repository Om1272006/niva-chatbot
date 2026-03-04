const crypto = require('crypto');

const cache = new Map();

function now() {
  return Date.now();
}

function normalizeText(text) {
  return String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function makeCacheKey({ userId, message, mode }) {
  const base = JSON.stringify({
    u: userId || 'anon',
    m: normalizeText(message),
    mode: mode || 'chat',
  });
  return crypto.createHash('sha256').update(base).digest('hex');
}

function getCached(key) {
  const item = cache.get(key);
  if (!item) return null;
  if (item.expiresAtMs <= now()) {
    cache.delete(key);
    return null;
  }
  return item.value;
}

function setCached(key, value, ttlMs = 10 * 60 * 1000) {
  cache.set(key, { value, expiresAtMs: now() + ttlMs });
}

module.exports = {
  makeCacheKey,
  getCached,
  setCached,
};

