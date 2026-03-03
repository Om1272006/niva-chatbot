const { callOpenAI } = require('./openai');
const { callAnthropic } = require('./anthropic');
const { callGemini } = require('./gemini');
const { callGrok } = require('./grok');

module.exports = {
  openai: callOpenAI,
  anthropic: callAnthropic,
  gemini: callGemini,
  grok: callGrok,
};

