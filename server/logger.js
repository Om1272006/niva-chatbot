const log = (level, message, meta = {}) => {
  // Single structured JSON log line for ingestion/analytics
  // eslint-disable-next-line no-console
  console.log(
    JSON.stringify({
      level,
      message,
      meta,
      timestamp: new Date().toISOString(),
    }),
  );
};

module.exports = {
  info: (msg, meta) => log('info', msg, meta),
  warn: (msg, meta) => log('warn', msg, meta),
  error: (msg, meta) => log('error', msg, meta),
};


