const fs = require('fs');
const path = require('path');
const logger = require('./logger');

function archivePrompt(promptId, payload) {
  if (!promptId) return;

  try {
    const now = new Date();
    const year = now.getUTCFullYear();
    const month = String(now.getUTCMonth() + 1).padStart(2, '0');
    const baseDir = path.join(__dirname, 'archive', String(year), month);

    if (!fs.existsSync(baseDir)) {
      fs.mkdirSync(baseDir, { recursive: true });
    }

    const filePath = path.join(baseDir, `prompt_${promptId}.json`);
    fs.writeFileSync(filePath, JSON.stringify(payload, null, 2), 'utf8');
  } catch (error) {
    logger.error('Local archive write failed', { error, promptId });
  }
}

module.exports = {
  archivePrompt,
};

