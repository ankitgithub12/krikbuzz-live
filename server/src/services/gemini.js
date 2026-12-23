import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';

export class AiUnavailableError extends Error {}
/** Gemini's own safety filter refused the prompt. */
export class AiBlockedError extends Error {}

const client = config.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: config.GEMINI_API_KEY,
      httpOptions: { ...(config.GEMINI_BASE_URL && { baseUrl: config.GEMINI_BASE_URL }) },
    })
  : null;

export const isAiConfigured = () => client !== null;

/** After repeated failures, skip a model for a while instead of making every caller wait. */
const breakers = new Map();
const FAILURES_TO_OPEN = 3;
const COOL_DOWN_MS = 30_000;

export const resetBreakers = () => breakers.clear();

function recordFailure(model, error) {
  const breaker = breakers.get(model) ?? { failures: 0, openUntil: 0 };
  breaker.failures += 1;
  if (error.status === 429 || breaker.failures >= FAILURES_TO_OPEN) {
    breaker.openUntil = Date.now() + COOL_DOWN_MS;
    breaker.failures = 0;
  }
  breakers.set(model, breaker);
}

/**
 * Ask Gemini for JSON and validate it.
 *
 * @param {object} request
 * @param {import('zod').ZodType} request.output validates the parsed response
 * @param {object} request.schema JSON schema sent to the model
 */
export async function generateJson({ model, system, prompt, schema, output }) {
  if (!client) throw new AiUnavailableError('GEMINI_API_KEY is not set');
  if ((breakers.get(model)?.openUntil ?? 0) > Date.now()) throw new AiUnavailableError(`${model} is cooling down`);

  let response;
  try {
    response = await client.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: system,
        responseMimeType: 'application/json',
        responseJsonSchema: schema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        abortSignal: AbortSignal.timeout(config.GEMINI_TIMEOUT_MS),
      },
    });
  } catch (error) {
    recordFailure(model, error);
    logger.warn({ model, status: error.status, err: error.message?.slice(0, 200) }, 'gemini request failed');
    throw new AiUnavailableError('Gemini request failed');
  }
  if (response.promptFeedback?.blockReason) throw new AiBlockedError(response.promptFeedback.blockReason);
  try {
    const value = output.parse(JSON.parse(response.text));
    breakers.delete(model);
    return value;
  } catch {
    recordFailure(model, {});
    throw new AiUnavailableError('Gemini returned an unusable response');
  }
}
