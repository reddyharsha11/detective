import { GoogleGenAI, Type } from '@google/genai';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let cachedClient = null;

const FALLBACK_MODELS = ['gemini-3-flash-preview', 'gemini-3.1-flash-lite'];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isTransientAiError = (err) => {
  const status = err?.status ?? err?.statusCode;
  const msg = String(err?.message || '');
  return (
    status === 503 ||
    status === 429 ||
    status === 502 ||
    status === 504 ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.toLowerCase().includes('high demand')
  );
};

const isModelNotFoundError = (err) => {
  const status = err?.status ?? err?.statusCode;
  const msg = String(err?.message || '');
  return status === 404 || msg.includes('NOT_FOUND');
};

/**
 * Returns a singleton GoogleGenAI client configured with the validated API key.
 * @returns {GoogleGenAI}
 */
export const getGeminiClient = () => {
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
};

/**
 * Executes a structured JSON generation call against the configured Gemini model
 * with automatic transient retry + fallback models, sanitizing upstream errors.
 * @param {object} params
 * @param {Array|string} params.contents - Prompt text or multimodal parts
 * @param {object} params.responseSchema - @google/genai Type schema for structured output
 * @param {string} [params.systemInstruction] - Optional system guidance
 * @param {number} [params.temperature=0.1] - Low temperature for deterministic structured outputs
 * @returns {Promise<unknown>} Parsed JSON object from Gemini response
 */
export const generateStructuredJson = async ({
  contents,
  responseSchema,
  systemInstruction,
  temperature = 0.1
}) => {
  const ai = getGeminiClient();
  const modelsToTry = Array.from(new Set([env.GEMINI_MODEL, ...FALLBACK_MODELS]));
  let lastError = null;

  for (let i = 0; i < modelsToTry.length; i += 1) {
    const model = modelsToTry[i];
    const maxAttemptsForModel = i === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttemptsForModel; attempt += 1) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents,
          config: {
            responseMimeType: 'application/json',
            responseSchema,
            temperature,
            ...(systemInstruction ? { systemInstruction } : {})
          }
        });

        const rawText = typeof response?.text === 'function' ? response.text() : response?.text;

        if (!rawText || typeof rawText !== 'string') {
          const err = new Error('Empty or invalid response from AI service');
          err.code = 'AI_EMPTY_RESPONSE';
          throw err;
        }

        try {
          return JSON.parse(rawText);
        } catch (parseErr) {
          const err = new Error(`Failed to parse structured JSON from AI service: ${parseErr.message}`);
          err.code = 'AI_INVALID_JSON';
          throw err;
        }
      } catch (err) {
        lastError = err;
        if (isTransientAiError(err)) {
          if (attempt < maxAttemptsForModel) {
            const backoffMs = env.NODE_ENV === 'test' ? 0 : 600 * attempt;
            await sleep(backoffMs);
            continue;
          }
          break; // try next fallback model
        }
        if (isModelNotFoundError(err)) {
          break; // try next fallback model
        }
        throw err;
      }
    }
  }

  if (env.NODE_ENV !== 'test') {
    logger.error('Upstream AI models failed', { error: lastError?.message || String(lastError) });
  }

  const sanitized = new Error(
    'Our verification assistant is temporarily busy due to high demand. Please try again in a few seconds.'
  );
  sanitized.code = 'AI_SERVICE_BUSY';
  sanitized.statusCode = 503;
  throw sanitized;
};

export { Type };
