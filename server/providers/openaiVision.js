const OpenAI = require('openai');
const config = require('../config');

const openai = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
  timeout: Number(process.env.OPENAI_VISION_TIMEOUT_MS || 8000),
});

function toDataUrl(mimetype, base64Image) {
  const safeType =
    mimetype === 'image/png' ? 'image/png' : mimetype === 'image/jpeg' ? 'image/jpeg' : 'image/jpeg';
  return `data:${safeType};base64,${base64Image}`;
}

async function callOpenAIVision(base64Image, mimetype = 'image/jpeg') {
  if (!config.OPENAI_API_KEY) {
    throw new Error('OPENAI_API_KEY is not set');
  }

  const start = Date.now();

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `
You are an expert image analyst.

Respond strictly in this format:

🔎 What I See:
(detailed description)

⚠ Issues Detected:
(if none, say "No visible issues detected")

💡 Suggestions:
(practical advice)
        `.trim(),
      },
      {
        role: 'user',
        content: [
          { type: 'text', text: 'Analyze this image carefully.' },
          {
            type: 'image_url',
            image_url: {
              url: toDataUrl(mimetype, base64Image),
            },
          },
        ],
      },
    ],
    max_tokens: 300,
    temperature: 0.4,
  });

  const latencyMs = Date.now() - start;

  return {
    provider: 'openai-vision',
    content: response.choices?.[0]?.message?.content || '',
    latencyMs,
    tokens: {
      total: response.usage?.total_tokens ?? null,
      input: response.usage?.prompt_tokens ?? null,
      output: response.usage?.completion_tokens ?? null,
    },
    estimatedCost: null,
  };
}

module.exports = { callOpenAIVision };

