function extractCity(text) {
  const cityMatch =
    text.match(/\b(?:i\s+live\s+in|i'm\s+from|i am from|my city is)\s+([A-Za-z\s]+?)([.,!?]|$)/i) ||
    text.match(/\bfrom\s+([A-Za-z\s]+?)([.,!?]|$)/i);
  if (!cityMatch) return null;
  return cityMatch[1].trim();
}

function extractProfession(text) {
  const profMatch =
    text.match(/\b(?:i am|i'm)\s+(?:a|an)?\s*([A-Za-z\s]+?(?:developer|engineer|student|designer|founder|doctor|lawyer|teacher|manager|marketer|entrepreneur|consultant))/i) ||
    text.match(/\bmy profession is\s+([A-Za-z\s]+?)([.,!?]|$)/i);
  if (!profMatch) return null;
  return profMatch[1].trim();
}

function extractInterests(text) {
  const interests = [];
  const patterns = [
    /\bi (?:really )?like\s+([A-Za-z\s,]+?)([.;!?]|$)/gi,
    /\bi love\s+([A-Za-z\s,]+?)([.;!?]|$)/gi,
    /\bi am interested in\s+([A-Za-z\s,]+?)([.;!?]|$)/gi,
    /\bmy hobbies? (?:are|is)\s+([A-Za-z\s,]+?)([.;!?]|$)/gi,
  ];

  for (const re of patterns) {
    let match;
    // eslint-disable-next-line no-cond-assign
    while ((match = re.exec(text))) {
      const raw = match[1] || '';
      raw
        .split(',')
        .map(s => s.trim())
        .filter(Boolean)
        .forEach(v => interests.push(v));
    }
  }

  // dedupe
  return [...new Set(interests)];
}

function extractUserFacts(message) {
  if (!message || typeof message !== 'string') return {};
  const text = message.trim();
  if (!text) return {};

  const facts = {};

  const city = extractCity(text);
  if (city) facts.city = city;

  const profession = extractProfession(text);
  if (profession) facts.profession = profession;

  const interests = extractInterests(text);
  if (interests.length) facts.interests = interests;

  return facts;
}

function extractFirstJsonObject(text) {
  if (!text || typeof text !== 'string') return null;

  // Remove common markdown fences
  const cleaned = text.replace(/```(?:json)?/gi, '```');
  const fenceIdx = cleaned.indexOf('```');
  let work = cleaned;
  if (fenceIdx !== -1) {
    const end = cleaned.indexOf('```', fenceIdx + 3);
    if (end !== -1) work = cleaned.slice(fenceIdx + 3, end);
  }

  const start = work.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  for (let i = start; i < work.length; i++) {
    const ch = work[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return work.slice(start, i + 1);
      }
    }
  }
  return null;
}

function sanitizeFacts(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const out = {};

  if (typeof obj.city === 'string' && obj.city.trim()) out.city = obj.city.trim();
  if (typeof obj.profession === 'string' && obj.profession.trim()) out.profession = obj.profession.trim();
  if (typeof obj.goals === 'string' && obj.goals.trim()) out.goals = obj.goals.trim();
  if (typeof obj.preferences === 'string' && obj.preferences.trim()) out.preferences = obj.preferences.trim();

  if (Array.isArray(obj.interests)) {
    const list = obj.interests.map(v => String(v).trim()).filter(Boolean);
    if (list.length) out.interests = [...new Set(list)];
  } else if (typeof obj.interests === 'string' && obj.interests.trim()) {
    const list = obj.interests
      .split(/[,\n]/)
      .map(v => v.trim())
      .filter(Boolean);
    if (list.length) out.interests = [...new Set(list)];
  }

  return out;
}

async function extractUserFactsWithAI(message, { providerCall, timeoutMs } = {}) {
  if (!message || typeof message !== 'string' || !message.trim()) return {};
  if (typeof providerCall !== 'function') return {};

  const system = [
    'Extract useful information about the user from the following message.',
    '',
    'Only return JSON with these optional fields:',
    'city',
    'profession',
    'interests',
    'goals',
    'preferences',
    '',
    'Return JSON only (no markdown, no extra text).',
  ].join('\n');

  const user = `Message:\n${message}\n\nReturn JSON only.`;

  const resp = await providerCall(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0, max_tokens: 200, timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : 8000 },
  );

  const raw = resp?.content || '';
  const jsonText = extractFirstJsonObject(raw) || raw.trim();
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return {};
  }

  return sanitizeFacts(parsed);
}

async function generateUserProfileSummaryWithAI(memory, { providerCall, timeoutMs } = {}) {
  if (!memory || typeof memory !== 'object') return null;
  if (typeof providerCall !== 'function') return null;

  const system = [
    'You create a short user profile summary for personalization.',
    'Return JSON only: {"profile_summary":"..."}',
    'Keep it 1 sentence, plain text, no emojis.',
    'Do not invent details. If unknown, omit them.',
  ].join('\n');

  const user = `User memory (JSON):\n${JSON.stringify(memory)}\n\nReturn JSON only.`;

  const resp = await providerCall(
    [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    { temperature: 0.2, max_tokens: 120, timeoutMs: typeof timeoutMs === 'number' ? timeoutMs : 8000 },
  );

  const raw = resp?.content || '';
  const jsonText = extractFirstJsonObject(raw) || raw.trim();
  let parsed;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }

  const summary = typeof parsed?.profile_summary === 'string' ? parsed.profile_summary.trim() : '';
  return summary || null;
}

module.exports = {
  extractUserFacts,
  extractUserFactsWithAI,
  generateUserProfileSummaryWithAI,
};

