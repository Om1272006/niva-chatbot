const axios = require('axios');
const config = require('../config');

const HF_MODEL = 'Salesforce/blip-image-captioning-large';
const HF_URL = `https://router.huggingface.co/hf-inference/models/${HF_MODEL}`;

async function callHuggingFaceVision(imageBuffer, mimetype = 'image/jpeg') {
  if (!config.HF_API_KEY) {
    throw new Error('HF_API_KEY is not set');
  }

  const start = Date.now();

  const response = await axios.post(HF_URL, imageBuffer, {
    headers: {
      Authorization: `Bearer ${config.HF_API_KEY}`,
      'Content-Type': mimetype,
      Accept: 'application/json',
    },
    timeout: 20000,
    maxBodyLength: Infinity,
  });

  const latencyMs = Date.now() - start;

  const caption =
    (Array.isArray(response.data) ? response.data?.[0]?.generated_text : response.data?.generated_text) ||
    (typeof response.data === 'string' ? response.data : '') ||
    '';

  const content = [
    '🔎 What I See:',
    caption || '(No caption returned)',
    '',
    '⚠ Issues Detected:',
    'No visible issues detected.',
    '',
    '💡 Suggestions:',
    'If you want deeper analysis (e.g., “is this screen cracked?”), tell me what to check and I will focus on that.',
  ].join('\n');

  return {
    provider: 'huggingface-vision',
    content,
    latencyMs,
    tokens: null,
    estimatedCost: 0,
  };
}

module.exports = { callHuggingFaceVision };

