const axios = require('axios');

async function logToDiscord({ promptId, userId, prompt, answer }) {
  const url = process.env.DISCORD_WEBHOOK_URL;
  if (!url) return;

  try {
    const lines = [
      promptId ? `**Prompt #${promptId}**` : null,
      userId ? `User: \`${userId}\`` : null,
      '',
      prompt ? `**User:** ${String(prompt).slice(0, 400)}` : null,
      '',
      answer ? `**AI:** ${String(answer).slice(0, 700)}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    if (!lines) return;

    await axios.post(url, { content: lines });
  } catch {
    // never break main flow if Discord fails
  }
}

module.exports = { logToDiscord };

