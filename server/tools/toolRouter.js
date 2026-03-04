const logger = require('../logger');
const providers = require('../providers');
const { TOOLS, isValidToolName } = require('./toolsRegistry');

function extractFirstJsonObject(text) {
  if (!text || typeof text !== 'string') return null;
  const start = text.indexOf('{');
  if (start === -1) return null;
  let depth = 0;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}

async function decideToolWithAI(userText) {
  const call = providers.github;
  if (typeof call !== 'function') {
    return { tool: 'chat', reason: 'github provider unavailable' };
  }

  const toolList = Object.values(TOOLS)
    .map(t => `- ${t.name}: ${t.description}`)
    .join('\n');

  const system = `You are a tool router for an AI assistant.

Choose the single best tool for the user request.

Available tools:
${toolList}

Rules:
- Return JSON only.
- Output schema: {"tool":"<tool_name>","reason":"<short reason>"}
- tool must be exactly one of: ${Object.keys(TOOLS).join(', ')}
`;

  try {
    const resp = await call(
      [
        { role: 'system', content: system },
        { role: 'user', content: String(userText || '') },
      ],
      { temperature: 0, max_tokens: 120, timeoutMs: 6000 },
    );

    const raw = resp?.content || '';
    const jsonText = extractFirstJsonObject(raw) || raw.trim();
    const parsed = JSON.parse(jsonText);
    const tool = parsed?.tool;
    const reason = typeof parsed?.reason === 'string' ? parsed.reason : '';

    if (!isValidToolName(tool)) {
      return { tool: 'chat', reason: 'invalid tool from router' };
    }

    return { tool, reason: reason.slice(0, 200) };
  } catch (error) {
    logger.warn('Tool router failed; defaulting to chat', { error });
    return { tool: 'chat', reason: 'router_error' };
  }
}

module.exports = { decideToolWithAI };

