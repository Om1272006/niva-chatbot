const OpenAI = require('openai');
const logger = require('./logger');
const config = require('./config');

const client = new OpenAI({
  apiKey: config.OPENAI_API_KEY,
});

async function judgeRank(promptText, candidates) {
  const enabled = process.env.JUDGE_ENABLED === 'true';
  if (!enabled || !client || !config.OPENAI_API_KEY) return {};
  if (!promptText || candidates.length < 2) return {};

  const model = process.env.JUDGE_MODEL || 'gpt-4.1-mini';

  const candidatePayload = candidates.map(c => ({
    provider: c.provider,
    content: c.content,
  }));

  const systemMessage =
    'You are a strict evaluation model. Given a user prompt and multiple model responses, ' +
    'you must rate each response from 0 to 1 for overall quality (accuracy, clarity, usefulness). ' +
    'Respond ONLY with JSON: {"scores":[{"provider":"openai","score":0.87},...]} and nothing else.';

  const userMessage = JSON.stringify({
    prompt: promptText,
    responses: candidatePayload,
  });

  try {
    const completion = await client.chat.completions.create({
      model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemMessage },
        { role: 'user', content: userMessage },
      ],
    });

    const content = completion.choices[0]?.message?.content || '{}';
    const parsed = JSON.parse(content);
    const scoresArray = Array.isArray(parsed.scores) ? parsed.scores : [];

    const byProvider = {};
    scoresArray.forEach(entry => {
      if (entry && typeof entry.provider === 'string' && typeof entry.score === 'number') {
        byProvider[entry.provider] = entry.score;
      }
    });

    return byProvider;
  } catch (error) {
    logger.error('Judge model evaluation failed', { error });
    return {};
  }
}

module.exports = {
  judgeRank,
};

