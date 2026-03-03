const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const rateLimit = require('express-rate-limit');

dotenv.config();

const orchestrate = require('./orchestrator');
const logger = require('./logger');
const { logBehaviorEvent, getBestProviderForPrompt } = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;
const MAX_PROMPT_CHARS = Number(process.env.MAX_PROMPT_CHARS || 8000);

app.use(cors());
app.use(express.json());

const limiter = rateLimit({
  windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS || 60_000), // 1 minute default
  max: Number(process.env.RATE_LIMIT_MAX_REQUESTS || 60),
});

app.use(limiter);

function basicInjectionFilter(text) {
  if (!text) return false;
  const lower = text.toLowerCase();
  const suspicious = ['ignore previous instructions', 'system prompt', 'act as'];
  return suspicious.some(s => lower.includes(s));
}

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'niva-backend' });
});

app.post('/chat', async (req, res) => {
  const { messages = [], metadata = {} } = req.body || {};

  const userTextCombined = messages
    .filter(m => m.role === 'user')
    .map(m => m.content || '')
    .join('\n\n');

  if (userTextCombined.length > MAX_PROMPT_CHARS) {
    return res.status(400).json({ error: 'Prompt too long' });
  }

  if (basicInjectionFilter(userTextCombined)) {
    logger.warn('Prompt blocked by injection filter');
    return res.status(400).json({ error: 'Prompt rejected by safety filter' });
  }

  try {
    const response = await orchestrate({ messages, metadata });
    res.json(response); // { best, candidates, scoring_details, prompt_id }
  } catch (error) {
    logger.error('Chat route error', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/behavior', async (req, res) => {
  const {
    sessionId,
    prompt_id: promptId,
    model_clicked,
    time_spent,
    copied,
    user_rating,
    first_model_opened,
    compare_mode_used,
    manual_sort_changed,
    regenerate_pressed,
    followup_generated,
    scroll_depth_percent,
    interaction_sequence,
  } = req.body || {};

  try {
    const systemBestProvider = await getBestProviderForPrompt(promptId);
    const userChosenProvider = model_clicked || first_model_opened || null;
    const preferenceConflict =
      !!systemBestProvider && !!userChosenProvider && systemBestProvider !== userChosenProvider;

    const record = await logBehaviorEvent({
      sessionId,
      promptId,
      modelClicked: model_clicked,
      timeSpentMs: time_spent,
      copied,
      userRating: user_rating,
      firstModelOpened: first_model_opened,
      compareModeUsed: compare_mode_used,
      manualSortChanged: manual_sort_changed,
      regeneratePressed: regenerate_pressed,
      followupGenerated: followup_generated,
      scrollDepthPercent: scroll_depth_percent,
      interactionSequence: interaction_sequence,
      preferenceConflict,
    });

    res.json({ status: 'ok', behavior: record });
  } catch (error) {
    logger.error('Behavior route error', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.listen(PORT, () => {
  logger.info(`Server listening on port ${PORT}`);
});

