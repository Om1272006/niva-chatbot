const TOOLS = {
  chat: {
    name: 'chat',
    description: 'Use the chat model to answer normally without browsing.',
  },
  web_search: {
    name: 'web_search',
    description:
      'Use live web search (Serper) and summarize with the chat model. Use for latest/current/news/price/weather/scores.',
  },
  analyze_image: {
    name: 'analyze_image',
    description: 'Analyze an uploaded image. (Used via /analyze/image endpoint)',
  },
  analyze_pdf: {
    name: 'analyze_pdf',
    description: 'Analyze an uploaded PDF. (Used via /analyze/pdf endpoint)',
  },
  analyze_file: {
    name: 'analyze_file',
    description: 'Analyze an uploaded text-based file. (Used via /analyze/file endpoint)',
  },
};

function isValidToolName(tool) {
  return !!tool && typeof tool === 'string' && Object.prototype.hasOwnProperty.call(TOOLS, tool);
}

module.exports = {
  TOOLS,
  isValidToolName,
};

