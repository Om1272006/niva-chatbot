const providers = require('../providers');
const logger = require('../logger');

function withTimeout(promise, ms, label) {
  if (!ms || ms <= 0) return promise;
  return Promise.race([
    promise,
    new Promise((_, reject) =>
      setTimeout(() => reject(new Error(`timeout:${label}`)), ms),
    ),
  ]);
}

function delayed(fn, delayMs) {
  if (!delayMs) return fn();
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      Promise.resolve()
        .then(fn)
        .then(resolve)
        .catch(reject);
    }, delayMs);
  });
}

async function callFastestSuccessful(messages, { timeoutMs = 6000 } = {}) {
  const order = [
    { name: 'github', delayMs: 0 },
    { name: 'gemini', delayMs: 100 },
    { name: 'grok', delayMs: 200 },
    { name: 'openai', delayMs: 300 },
  ];

  const attempts = order
    .filter(o => typeof providers[o.name] === 'function')
    .map(o =>
      withTimeout(
        delayed(() => providers[o.name](messages), o.delayMs),
        timeoutMs,
        o.name,
      ).catch(err => {
        logger.warn('Provider attempt failed', { provider: o.name, error: err?.message || err });
        throw err;
      }),
    );

  if (!attempts.length) return null;

  try {
    // First promise to fulfill wins
    return await Promise.any(attempts);
  } catch (error) {
    logger.error('All providers failed', { error });
    return null;
  }
}

module.exports = {
  callFastestSuccessful,
};

