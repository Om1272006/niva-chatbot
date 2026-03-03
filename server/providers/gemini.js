const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');

const apiKey = config.GEMINI_API_KEY;
const genAI = apiKey ? new GoogleGenerativeAI(apiKey) : null;

async function callGemini(messages) {
  if (!genAI) {
    throw new Error('GEMINI_API_KEY is not set');
  }

  const start = Date.now();

  const model = genAI.getGenerativeModel({
    model: process.env.GEMINI_MODEL || 'gemini-1.5-pro',
  });

  const prompt = messages
    .map(m => `${m.role.toUpperCase()}: ${m.content}`)
    .join('\n');

  const result = await model.generateContent(prompt);
  const response = result.response.text();

  const latencyMs = Date.now() - start;

  return {
    provider: 'gemini',
    content: response,
    latencyMs,
    tokens: {
      input: 0,
      output: 0,
      total: 0,
    },
    estimatedCost: 0,
  };
}

module.exports = { callGemini };

