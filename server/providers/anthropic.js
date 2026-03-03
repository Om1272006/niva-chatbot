const Anthropic = require('@anthropic-ai/sdk');
const config = require('../config');

const client = new Anthropic({
  apiKey: config.ANTHROPIC_API_KEY,
});

function estimateCost({ inputTokens = 0, outputTokens = 0 }) {
  const provider = 'anthropic';
  const inputRate =
    Number(
      process.env[`${provider.toUpperCase()}_INPUT_COST_PER_1K`] ||
        0.003,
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

async function callAnthropic(messages) {
  if (!config.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is not set');
  }

  const system = messages.find(m => m.role === 'system')?.content;
  const nonSystem = messages.filter(m => m.role !== 'system');

  const content = nonSystem.map(m => ({
    role: m.role === 'assistant' ? 'assistant' : 'user',
    content: m.content,
  }));

  const start = Date.now();
  const response = await client.messages.create({
    model: process.env.ANTHROPIC_MODEL || 'claude-3-5-sonnet-20241022',
    max_tokens: 1024,
    system,
    messages: content,
  });

  const latencyMs = Date.now() - start;

  const textBlock = response.content.find(block => block.type === 'text');
  const usage = response.usage || {};
  const inputTokens = usage.input_tokens || 0;
  const outputTokens = usage.output_tokens || 0;

  return {
    provider: 'anthropic',
    content: textBlock ? textBlock.text : '',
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

module.exports = { callAnthropic };

