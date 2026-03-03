const axios = require('axios');
const config = require('../config');

async function callGrok(messages) {
  if (!config.GROK_API_KEY) {
    throw new Error('GROK_API_KEY is not set');
  }

  const start = Date.now();

  const response = await axios.post(
    'https://api.x.ai/v1/chat/completions',
    {
      model: process.env.GROK_MODEL || 'grok-beta',
      messages,
    },
    {
      headers: {
        Authorization: `Bearer ${config.GROK_API_KEY}`,
        'Content-Type': 'application/json',
      },
    },
  );

  const latencyMs = Date.now() - start;

  const usage = response.data.usage || {};
  const inputTokens = usage.prompt_tokens || usage.input_tokens || 0;
  const outputTokens = usage.completion_tokens || usage.output_tokens || 0;

  return {
    provider: 'grok',
    content: response.data.choices?.[0]?.message?.content || '',
    latencyMs,
    tokens: {
      input: inputTokens,
      output: outputTokens,
      total: inputTokens + outputTokens,
    },
    estimatedCost: 0, // pricing TBD; track via logs first
  };
}

module.exports = { callGrok };

