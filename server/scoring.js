const { getEmbedding, cosineSimilarity } = require('./embeddings');

function computeStructureScore(text) {
  if (!text) return 0;
  let score = 0;

  const lines = text.split('\n');
  if (lines.length > 1) score += 0.5;

  const hasBullets = lines.some(l => l.trim().startsWith('-') || l.trim().match(/^\d+\./));
  if (hasBullets) score += 0.5;

  const hasParagraphs = text.includes('\n\n');
  if (hasParagraphs) score += 0.5;

  return score;
}

function computeStructureQuality(text) {
  if (!text) return 0;
  const length = text.length;
  if (length < 40) return 0.2;
  if (length < 200) return 0.8;
  if (length < 1200) return 1;
  return 0.7;
}

function computeBehaviorAdjustment(provider, metadata = {}) {
  const signals = metadata.behavior || {};
  let adj = 0;

  if (signals.modelClicked === provider) adj += 0.3;
  if (typeof signals.userRating === 'number') {
    adj += Math.max(-0.3, Math.min(0.3, (signals.userRating - 3) * 0.1));
  }
  if (typeof signals.timeSpentMs === 'number') {
    const seconds = signals.timeSpentMs / 1000;
    adj += Math.min(0.2, seconds / 60 / 5);
  }

  return adj;
}

async function scoreCandidates({ promptText, candidates, metadata, judgeScores = {} }) {
  const promptEmbedding = await getEmbedding(promptText);

  const results = [];

  for (const candidate of candidates) {
    const { provider, content } = candidate;
    const responseEmbedding = await getEmbedding(content);
    const semanticSimilarity = cosineSimilarity(promptEmbedding, responseEmbedding);
    const judgeScore = typeof judgeScores[provider] === 'number' ? judgeScores[provider] : 0;
    const structure = computeStructureScore(content);
    const clarity = computeStructureQuality(content);
    const behaviorAdj = computeBehaviorAdjustment(provider, metadata);

    const totalScore =
      0.4 * semanticSimilarity +
      0.3 * judgeScore +
      0.3 * (structure + clarity) / 2;

    results.push({
      ...candidate,
      score: {
        totalScore,
        breakdown: {
          semanticSimilarity,
          judgeScore,
          structure,
          clarity,
          behaviorAdj,
        },
      },
    });
  }

  return results;
}

module.exports = {
  scoreCandidates,
};


