const providers = require('./providers');
const { scoreCandidates } = require('./scoring');
const { judgeRank } = require('./judge');
const logger = require('./logger');
const { createPromptSession, logModelResponse } = require('./db');
const { archivePrompt } = require('./archive');

async function orchestrate({ messages = [], metadata = {} }) {
  logger.info('Orchestration started', { metadata });

  const allProviderNames = Object.keys(providers);
  const requestedProviders = Array.isArray(metadata.activeProviders)
    ? metadata.activeProviders
    : null;
  const compareMode = Boolean(metadata.compareMode);
  const primaryProvider = (process.env.PRIMARY_PROVIDER || 'openai').toLowerCase();
  const shadowEvalEnabled = process.env.SHADOW_EVAL === 'true';

  let activeProviders;
  if (compareMode) {
    activeProviders =
      requestedProviders && requestedProviders.length
        ? requestedProviders.filter(name => providers[name])
        : allProviderNames;
  } else {
    activeProviders = [primaryProvider].filter(name => providers[name]);
  }

  // Create prompt record first to tie everything together
  const promptRecord = await createPromptSession({
    userId: metadata.userId,
    messages,
    metadata,
  });
  const promptId = promptRecord?.id || null;

  const sharedScoreMetadata = {
    userPrompt:
      messages
        .filter(m => m.role === 'user')
        .map(m => m.content)
        .join('\n\n') || '',
    messages,
    metadata,
  };

  const settled = await Promise.allSettled(
    activeProviders.map(name => providers[name](messages)),
  );

  const successful = [];
  settled.forEach((result, index) => {
    const providerName = activeProviders[index];
    if (result.status === 'fulfilled') {
      successful.push(result.value);
    } else {
      logger.error('Provider call failed', { provider: providerName, error: result.reason });
    }
  });

  if (!compareMode && shadowEvalEnabled) {
    const shadowProviders = allProviderNames.filter(
      name => !activeProviders.includes(name) && providers[name],
    );

    const shadowSettled = await Promise.allSettled(
      shadowProviders.map(name => providers[name](messages)),
    );

    shadowSettled.forEach((result, index) => {
      const providerName = shadowProviders[index];
      if (result.status === 'fulfilled') {
        successful.push(result.value);
      } else {
        logger.error('Shadow provider call failed', {
          provider: providerName,
          error: result.reason,
        });
      }
    });
  }

  const judgeScores = await judgeRank(sharedScoreMetadata.userPrompt, successful);

  const scoredCandidates = await scoreCandidates({
    promptText: sharedScoreMetadata.userPrompt,
    candidates: successful,
    metadata: sharedScoreMetadata,
    judgeScores,
  });

  const totalCost = scoredCandidates.reduce(
    (sum, c) => sum + (c.estimatedCost || 0),
    0,
  );

  // Persist all model responses
  await Promise.all(
    scoredCandidates.map(c =>
      logModelResponse({
        promptId,
        provider: c.provider,
        content: c.content,
        latencyMs: c.latencyMs,
        tokens: c.tokens?.total ?? null,
        cost: c.estimatedCost ?? null,
        score: c.score,
      }),
    ),
  );

  // Choose best by totalScore; if no scoring data, fall back to first
  let bestCandidate = scoredCandidates[0] || null;
  for (const c of scoredCandidates) {
    if (
      !bestCandidate ||
      (c.score?.totalScore ?? -Infinity) > (bestCandidate.score?.totalScore ?? -Infinity)
    ) {
      bestCandidate = c;
    }
  }

  logger.info('Orchestration finished', {
    bestProvider: bestCandidate?.provider,
    promptId,
    totalCost,
  });

  const scoringDetails = scoredCandidates.reduce((acc, c) => {
    acc[c.provider] = c.score;
    return acc;
  }, {});

  const visibleCandidates =
    compareMode || shadowEvalEnabled ? scoredCandidates : bestCandidate ? [bestCandidate] : [];

  // Local archive for dev; replace with S3/R2 in production.
  archivePrompt(promptId, {
    prompt_id: promptId,
    messages,
    metadata,
    best: bestCandidate,
    candidates: scoredCandidates,
    scoring_details: scoringDetails,
    total_cost: totalCost,
    timestamp: new Date().toISOString(),
  });

  return {
    best: bestCandidate,
    candidates: visibleCandidates,
    scoring_details: scoringDetails,
    prompt_id: promptId,
    total_cost: totalCost,
  };
}

module.exports = orchestrate;

