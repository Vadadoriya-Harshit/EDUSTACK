// Single integration point for EduStack AI. Swap this file to change provider.
const { GoogleGenAI } = require('@google/genai');
const config = require('../config/env');
const ApiError = require('../utils/ApiError');

const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3-flash-preview', 'gemini-3.6-flash', 'gemini-3.5-flash'];
const cooldownUntil = new Map();
let client;
const isConfigured = () => !!config.gemini.apiKey;
// Gemini 2.5/3.x non-lite models spend thinking tokens out of maxOutputTokens by default; disable thinking for fast, complete replies.
const modelExtras = (model) => (/gemini-(?:2\.5|3\.)/i.test(model) && !/lite|gemma/i.test(model) ? { thinkingConfig: { thinkingBudget: 0 } } : {});

function getClient() {
  if (!isConfigured()) throw new ApiError(503, 'EduStack AI features are not configured on the server.');
  return (client ||= new GoogleGenAI({ apiKey: config.gemini.apiKey }));
}

const statusOf = (e) => Number(e?.status || e?.code) || 0;
const isRetryable = (e) => [404, 429, 503, 504].includes(statusOf(e)) || /RESOURCE_EXHAUSTED|UNAVAILABLE|DEADLINE_EXCEEDED|NOT_FOUND/i.test(String(e?.message || ''));
const coolDown = (model) => cooldownUntil.set(model, Date.now() + 5 * 60 * 1000);
const candidates = () => {
  const list = [...new Set([config.gemini.model, ...FALLBACK_MODELS].filter(Boolean))];
  const now = Date.now();
  const ready = list.filter((m) => (cooldownUntil.get(m) || 0) <= now);
  return ready.length ? ready : list;
};

function wrap(e) {
  if (e instanceof ApiError) return e;
  const status = statusOf(e);
  if (status === 429) return new ApiError(429, 'The AI service is busy. Please try again in a moment.');
  console.error('[ai]', e?.message || e);
  return new ApiError(502, 'The AI service could not complete this request.');
}

async function withFallback(fn) {
  let lastErr;
  for (const model of candidates()) {
    try {
      return await fn(model);
    } catch (e) {
      lastErr = e;
      if (isRetryable(e)) { coolDown(model); continue; }
      throw wrap(e);
    }
  }
  throw wrap(lastErr);
}

async function generateText({ system, prompt, temperature = 0.4, maxOutputTokens = 1200 }) {
  return withFallback(async (model) => {
    const r = await getClient().models.generateContent({
      model, contents: prompt,
      config: { systemInstruction: system, temperature, maxOutputTokens, ...modelExtras(model) },
    });
    return (r.text || '').trim();
  });
}

async function generateJson({ system, prompt, schema, temperature = 0.5 }) {
  return withFallback(async (model) => {
    const r = await getClient().models.generateContent({
      model, contents: prompt,
      config: { systemInstruction: system, temperature, responseMimeType: 'application/json', responseSchema: schema, ...modelExtras(model) },
    });
    return JSON.parse(r.text);
  });
}

// Async generator of text deltas for server-sent events with transparent model fallback before first output.
async function* streamChat({ system, contents, temperature = 0.3, maxOutputTokens = 1024 }) {
  let lastErr;
  for (const model of candidates()) {
    let yielded = false;
    try {
      const stream = await getClient().models.generateContentStream({
        model, contents, config: { systemInstruction: system, temperature, maxOutputTokens, ...modelExtras(model) },
      });
      for await (const chunk of stream) {
        if (chunk.text) { yielded = true; yield chunk.text; }
      }
      return;
    } catch (e) {
      lastErr = e;
      if (!yielded && isRetryable(e)) { coolDown(model); continue; }
      throw wrap(e);
    }
  }
  throw wrap(lastErr);
}

// Upload a local audio/video file, wait until it is processed, and return the transcript text.
async function transcribeFile(absPath, mimeType) {
  const c = getClient();
  let file;
  try {
    file = await c.files.upload({ file: absPath, config: { mimeType } });
    for (let i = 0; i < 120 && file.state === 'PROCESSING'; i += 1) {
      await new Promise((r) => setTimeout(r, 5000));
      file = await c.files.get({ name: file.name });
    }
    if (file.state !== 'ACTIVE') throw new Error(`file state ${file.state}`);
    const text = await withFallback(async (model) => {
      const r = await c.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ fileData: { fileUri: file.uri, mimeType: file.mimeType } }, { text: 'Transcribe all spoken content of this lesson accurately in its original language. Plain text paragraphs only; no timestamps, no commentary.' }] }],
        config: { temperature: 0, maxOutputTokens: 60000, ...modelExtras(model) },
      });
      const out = (r.text || '').trim();
      if (!out) throw new Error('empty transcript');
      return out;
    });
    return text;
  } catch (e) {
    throw wrap(e);
  } finally {
    if (file?.name) c.files.delete({ name: file.name }).catch(() => {});
  }
}

// Multimodal one-shot/streaming helper: contents may include inlineData parts (images).
module.exports = { isConfigured, generateText, generateJson, streamChat, transcribeFile };
