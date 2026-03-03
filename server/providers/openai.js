const OpenAI = require('openai');
const config = require('../config');

const client = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
});

function estimateCost({ inputTokens = 0, outputTokens = 0 }) {
  const provider = 'openai';
  const inputRate =
    Number(
      process.env[`${provider.toUpperCase()}_INPUT_COST_PER_1K`] ||
        0.005,
    ) || 0;
  const outputRate =
    Number(
      process.env[`${provider.toUpperCase()}_OUTPUT_COST_PER_1K`] ||
        0.015,
    ) || 0;

  const inCost = (inputTokens / 1000) * inputRate;
  const outCost = (outputTokens / 1000) * outputRate;
  return Number((inCost + outCost).toFixed(6));
}

async function callOpenAI(messages) {
  if (!config.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not set');
  }

  const start = Date.now();
  const completion = await client.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    messages,
  });

  const latencyMs = Date.now() - start;
  const usage = completion.usage || {};
  const inputTokens = usage.prompt_tokens || 0;
  const outputTokens = usage.completion_tokens || 0;

  const content = completion.choices[0]?.message?.content || '';

  return {
    provider: 'openai',
    content,
    latencyMs,
    tokens: {
      input: inputTokens,
      output: outputTokens,
      total: inputTokens + outputTokens,
    },
    estimatedCost: estimateCost({
      inputTokens,
      outputTokens,
    }),
  };
}

module.exports = { callOpenAI };

