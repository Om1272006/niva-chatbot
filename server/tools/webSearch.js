const axios = require('axios');

async function webSearch(query) {
  try {
    const response = await axios.post(
      'https://google.serper.dev/search',
      { q: query },
      {
        headers: {
          'X-API-KEY': process.env.SERPER_API_KEY,
          'Content-Type': 'application/json',
        },
        timeout: 3000, // Serper timeout; do NOT use 2000ms
      },
    );

    const results = response.data.organic || [];

    return results.slice(0, 5).map(r => ({
      title: r.title,
      snippet: r.snippet,
      link: r.link,
    }));
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Web search failed:', error.message);
    return [];
  }
}

module.exports = { webSearch };

