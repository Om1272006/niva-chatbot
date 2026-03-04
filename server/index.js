const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const rateLimit = require('express-rate-limit');
const { createClient } = require('@supabase/supabase-js');

dotenv.config();

const orchestrate = require('./orchestrator');
const logger = require('./logger');
const { logBehaviorEvent, getBestProviderForPrompt, createPromptSession, logModelResponse } = require('./db');
const providers = require('./providers');
const { callHuggingFaceVision } = require('./providers/huggingfaceVision');
const upload = require('./middleware/upload');
const pdfParse = require('pdf-parse-fork');

const app = express();
const PORT = process.env.PORT || 5000;
const MAX_PROMPT_CHARS = Number(process.env.MAX_PROMPT_CHARS || 8000);

const supabase =
  process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_KEY
    ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
        auth: { persistSession: false },
      })
    : null;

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

function sseWrite(res, { event, data }) {
  if (event) res.write(`event: ${event}\n`);
  const payload = typeof data === 'string' ? data : JSON.stringify(data);
  // split to keep SSE format safe
  for (const line of payload.split('\n')) {
    res.write(`data: ${line}\n`);
  }
  res.write('\n');
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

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

  const userId = metadata.userId || null;
  const conversationId = metadata.conversationId || null;

  try {
    if (supabase) {
      // Only insert into chat UI tables if conversationId is available
      const userRow = { content: userTextCombined, role: 'user', conversation_id: conversationId };
      if (userId) userRow.user_id = userId;
      const { data: userData, error: userError } = conversationId
        ? await supabase.from('messages').insert([userRow])
        : { data: null, error: null };

      // eslint-disable-next-line no-console
      console.log('USER INSERT:', userData, userError);
    }

    const response = await orchestrate({ messages, metadata });

    if (supabase && response?.best?.content) {
      const assistantRow = {
        content: response.best.content,
        role: 'assistant',
        conversation_id: conversationId,
      };
      if (userId) assistantRow.user_id = userId;
      const { data: aiData, error: aiError } = conversationId
        ? await supabase.from('messages').insert([assistantRow])
        : { data: null, error: null };

      // eslint-disable-next-line no-console
      console.log('AI INSERT:', aiData, aiError);
    }

    if (!response?.best?.content) {
      return res.json({
        best: {
          content: 'AI providers are currently unavailable due to quota or network limits. Please try again later.',
        },
      });
    }

    res.json(response); // { best, candidates, scoring_details, prompt_id }
  } catch (error) {
    logger.error('Chat route error', { error });
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/chat/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let closed = false;
  req.on('close', () => {
    closed = true;
  });

  try {
    const { messages = [], metadata = {} } = req.body || {};
    sseWrite(res, { event: 'status', data: { ok: true, started: true } });

    const response = await orchestrate({ messages, metadata });
    const text = response?.best?.content || '';

    // Simulated streaming: chunk the final text into small pieces.
    const chunkSize = 40;
    for (let i = 0; i < text.length; i += chunkSize) {
      if (closed) return;
      const chunk = text.slice(i, i + chunkSize);
      sseWrite(res, { event: 'token', data: chunk });
      // small delay for UX; keep short
      // eslint-disable-next-line no-await-in-loop
      await sleep(10);
    }

    if (!closed) {
      sseWrite(res, { event: 'done', data: { prompt_id: response?.prompt_id || null } });
      res.end();
    }
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('STREAM ERROR:', error?.response?.data || error?.message || error);
    if (!closed) {
      sseWrite(res, { event: 'error', data: { error: 'Streaming failed' } });
      res.end();
    }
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

app.delete('/conversations/:id', async (req, res) => {
  try {
    if (!supabase) {
      return res.status(500).json({ error: 'Supabase not configured' });
    }
    const { id } = req.params;

    await supabase.from('messages').delete().eq('conversation_id', id);
    await supabase.from('conversations').delete().eq('id', id);

    return res.json({ status: 'ok' });
  } catch (error) {
    logger.error('Delete conversation error', { error });
    return res.status(500).json({ error: 'Failed to delete conversation' });
  }
});

app.post('/auth/signup', async (req, res) => {
  const { name, email, password } = req.body || {};

  if (!supabase) {
    return res.status(500).json({ error: 'Auth not configured' });
  }

  if (!email || !password || !name) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }

  try {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { name },
      },
    });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    const userId = data.user?.id;

    if (userId) {
      await supabase.from('profiles').insert(
        {
          id: userId,
          name,
          email,
        },
        { upsert: true },
      );
    }

    return res.json({
      user: data.user,
      session: data.session,
    });
  } catch (error) {
    logger.error('Signup error', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/auth/login', async (req, res) => {
  const { email, password } = req.body || {};

  if (!supabase) {
    return res.status(500).json({ error: 'Auth not configured' });
  }

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    return res.json({
      user: data.user,
      session: data.session,
    });
  } catch (error) {
    logger.error('Login error', { error });
    return res.status(500).json({ error: 'Internal server error' });
  }
});

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png'];
const ALLOWED_PDF_TYPE = 'application/pdf';
const ALLOWED_TEXT_MIME_TYPES = [
  'text/plain',
  'text/markdown',
  'application/json',
  'text/csv',
];

app.post('/analyze/image', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No image provided' });
    }
    if (!ALLOWED_IMAGE_TYPES.includes(req.file.mimetype)) {
      return res.status(400).json({ error: 'Unsupported image type. Only image/jpeg and image/png allowed.' });
    }

    const userId = req.body.user_id || null;
    const questionRaw = typeof req.body.question === 'string' ? req.body.question : '';
    const question = (questionRaw || '').trim();
    const promptRecord = await createPromptSession({
      userId,
      messages: [{ role: 'user', content: question ? `Image question: ${question}` : 'Image analysis request' }],
      metadata: { file_type: 'image' },
    });
    const promptId = promptRecord?.id || null;

    const base64Image = req.file.buffer.toString('base64');
    let result;
    try {
      // Captioning models can't answer arbitrary questions; if user asks something, use GitHub vision directly.
      if (question) throw new Error('bypass_hf_caption_for_question');
      result = await callHuggingFaceVision(req.file.buffer, req.file.mimetype);
    } catch (hfError) {
      // If HF router blocks (permissions/404), fall back to GitHub vision so user still gets an answer.
      // eslint-disable-next-line no-console
      console.error(
        'HF VISION ERROR:',
        hfError?.response?.status,
        hfError?.response?.data || hfError?.message || hfError,
      );

      const mime = req.file.mimetype === 'image/png' ? 'png' : 'jpeg';
      const promptText = question || 'Analyze this image carefully.';
      const visionMessages = [
        {
          role: 'system',
          content: `You are an expert image analyst. Analyze the image thoroughly. Respond strictly in this format:

🔎 What I See:
(detailed description)

⚠ Issues Detected:
(if none, say "No visible issues detected")

💡 Suggestions:
(practical advice)`,
        },
        {
          role: 'user',
          content: [
            { type: 'text', text: promptText },
            {
              type: 'image_url',
              image_url: { url: `data:image/${mime};base64,${base64Image}` },
            },
          ],
        },
      ];

      // Vision can be slower + larger payloads; allow a longer timeout than normal chat.
      const visionTimeoutMs = Number(process.env.GITHUB_VISION_TIMEOUT_MS || 20000);
      result = await providers.github(visionMessages, { timeoutMs: visionTimeoutMs });
    }
    if (!result?.content) {
      return res.status(500).json({ error: 'Image analysis failed' });
    }

    await logModelResponse({
      promptId,
      provider: result.provider,
      content: result.content,
      latencyMs: result.latencyMs,
      tokens: result.tokens?.total ?? null,
      cost: result.estimatedCost ?? null,
      score: { totalScore: 0, breakdown: {} },
    });

    res.json({ best: result, prompt_id: promptId });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('VISION ERROR:', error?.response?.data || error);
    logger.error('Image analysis error', { error: error?.response?.data || String(error) });
    res.status(500).json({ error: 'Image analysis failed' });
  }
});

app.post('/analyze/file', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No file provided' });
    if (!ALLOWED_TEXT_MIME_TYPES.includes(req.file.mimetype)) {
      return res.status(400).json({
        error:
          'Unsupported file type. Allowed: text/plain, text/markdown, application/json, text/csv',
      });
    }

    const userId = req.body.user_id || null;
    const questionRaw = typeof req.body.question === 'string' ? req.body.question : '';
    const question = (questionRaw || '').trim();

    const promptRecord = await createPromptSession({
      userId,
      messages: [{ role: 'user', content: question ? `File question: ${question}` : 'File analysis request' }],
      metadata: { file_type: 'file', mime: req.file.mimetype, filename: req.file.originalname },
    });
    const promptId = promptRecord?.id || null;

    const text = (req.file.buffer.toString('utf8') || '').slice(0, 12000);
    const sys = `You are a professional file analyst. The user uploaded a text-based file.

Return in this format:

📄 Summary:
🔑 Key points:
⚠ Important notes / risks:
✅ Answer to the user's question (if any):`;

    const userContent = question
      ? `User question:\n${question}\n\nFile content:\n${text}`
      : `File content:\n${text}`;

    const docTimeoutMs = Number(process.env.GITHUB_DOC_TIMEOUT_MS || 20000);
    const response = await providers.github(
      [
      { role: 'system', content: sys },
      { role: 'user', content: userContent },
      ],
      { timeoutMs: docTimeoutMs },
    );

    if (!response?.content) return res.status(500).json({ error: 'File analysis failed' });

    await logModelResponse({
      promptId,
      provider: response.provider,
      content: response.content,
      latencyMs: response.latencyMs,
      tokens: response.tokens?.total ?? null,
      cost: response.estimatedCost ?? null,
      score: { totalScore: 0, breakdown: {} },
    });

    res.json({ best: response, prompt_id: promptId });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('FILE ANALYSIS ERROR:', error?.response?.data || error?.message || error);
    logger.error('File analysis error', {
      error: error?.response?.data || error?.message || String(error),
    });
    const status = Number(error?.response?.status || 500);
    if (error?.code === 'ECONNABORTED') {
      return res.status(504).json({
        error:
          'File analysis timed out. Try again or increase GITHUB_DOC_TIMEOUT_MS in server/.env.',
      });
    }
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: 'File analysis failed' });
  }
});

app.post('/analyze/pdf', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No PDF provided' });
    }
    if (req.file.mimetype !== ALLOWED_PDF_TYPE) {
      return res.status(400).json({ error: 'Only PDF allowed.' });
    }

    const userId = req.body.user_id || null;
    const questionRaw = typeof req.body.question === 'string' ? req.body.question : '';
    const question = (questionRaw || '').trim();
    const promptRecord = await createPromptSession({
      userId,
      messages: [{ role: 'user', content: question ? `PDF question: ${question}` : 'PDF analysis request' }],
      metadata: { file_type: 'pdf' },
    });
    const promptId = promptRecord?.id || null;

    const data = await pdfParse(req.file.buffer);
    const extractedText = (data.text || '').slice(0, 12000);

    const sys = `You are a professional document analyst. Respond in this format:

📄 Document Summary:
🔑 Key Points:
⚠ Risks / Important Notes:
✅ Answer to the user's question (if any):`;

    const userContent = question
      ? `User question:\n${question}\n\nPDF text:\n${extractedText}`
      : extractedText;

    const docMessages = [
      {
        role: 'system',
        content: sys,
      },
      { role: 'user', content: userContent },
    ];

    const docTimeoutMs = Number(process.env.GITHUB_DOC_TIMEOUT_MS || 20000);
    const response = await providers.github(docMessages, { timeoutMs: docTimeoutMs });
    if (!response?.content) {
      return res.status(500).json({ error: 'PDF analysis failed' });
    }

    await logModelResponse({
      promptId,
      provider: response.provider,
      content: response.content,
      latencyMs: response.latencyMs,
      tokens: response.tokens?.total ?? null,
      cost: response.estimatedCost ?? null,
      score: { totalScore: 0, breakdown: {} },
    });

    res.json({ best: response, prompt_id: promptId });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('PDF ANALYSIS ERROR:', error?.response?.data || error?.message || error);
    logger.error('PDF analysis error', {
      error: error?.response?.data || error?.message || String(error),
    });
    const status = Number(error?.response?.status || 500);
    if (error?.code === 'ECONNABORTED') {
      return res.status(504).json({
        error:
          'PDF analysis timed out. Try again or increase GITHUB_DOC_TIMEOUT_MS in server/.env.',
      });
    }
    res.status(status >= 400 && status < 600 ? status : 500).json({ error: 'PDF analysis failed' });
  }
});

app.listen(PORT, () => {
  logger.info(`Server listening on port ${PORT}`);
});

