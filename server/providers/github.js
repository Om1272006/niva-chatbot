const axios = require('axios');
const config = require('../config');

async function callGitHub(messages, options = {}) {
  if (!config.GITHUB_TOKEN) {
    throw new Error('GITHUB_TOKEN is not set');
  }

  const start = Date.now();

  const timeoutMs =
    typeof options.timeoutMs === 'number'
      ? options.timeoutMs
      : Number(process.env.GITHUB_TIMEOUT_MS || 6000);

  const temperature =
    typeof options.temperature === 'number' ? options.temperature : 0.5;

  const maxTokens =
    typeof options.max_tokens === 'number'
      ? options.max_tokens
      : typeof options.maxTokens === 'number'
        ? options.maxTokens
        : 250;

  const model = typeof options.model === 'string' && options.model.trim()
    ? options.model.trim()
    : config.GITHUB_MODEL;

  const response = await axios.post(
    'https://models.inference.ai.azure.com/chat/completions',
    {
      model,
      messages,
      temperature,
      max_tokens: maxTokens,
    },
    {
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${config.GITHUB_TOKEN}`,
      },
      timeout: timeoutMs,
    },
  );

  const latencyMs = Date.now() - start;

  const usage = response.data.usage || {};
  const totalTokens = usage.total_tokens || null;

  return {
    provider: 'github',
    content: response.data.choices?.[0]?.message?.content || '',
    latencyMs,
    tokens: {
      total: totalTokens,
      input: usage.prompt_tokens || null,
      output: usage.completion_tokens || null,
    },
    estimatedCost: 0,
  };
}

module.exports = { callGitHub };

