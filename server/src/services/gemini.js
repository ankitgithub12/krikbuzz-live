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

/** Answers a fan is waiting for: the main model, then the lighter one twice. */
export const withBackup = () => [config.GEMINI_MODEL, config.GEMINI_COMMENTARY_MODEL, config.GEMINI_COMMENTARY_MODEL];

const isResting = (model) => (breakers.get(model)?.openUntil ?? 0) > Date.now();

/**
 * Ask Gemini for JSON and validate it.
 *
 * @param {object} request
 * @param {string|string[]} request.model one model, or several to try in order
 *   within a single GEMINI_TIMEOUT_MS
 * @param {import('zod').ZodType} request.output validates the parsed response
 * @param {object} request.schema JSON schema sent to the model
 */
export async function generateJson({ model, ...request }) {
  if (!client) throw new AiUnavailableError('GEMINI_API_KEY is not set');
  const models = [model].flat();
  const deadline = Date.now() + config.GEMINI_TIMEOUT_MS;
  let failure = new AiUnavailableError(`${models.at(-1)} is cooling down`);

  for (const [index, name] of models.entries()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    const lastResort = models.length > 1 && index === models.length - 1;
    if (isResting(name) && !lastResort) continue;
    // Leave time for the next model if this one hangs.
    const timeoutMs = index === models.length - 1 ? remaining : Math.min(remaining, config.GEMINI_TIMEOUT_MS / 2);
    try {
      return await askModel(name, request, Math.ceil(timeoutMs));
    } catch (error) {
      if (!(error instanceof AiUnavailableError)) throw error;
      failure = error;
    }
  }
  throw failure;
}

async function askModel(model, { system, prompt, schema, output }, timeoutMs) {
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
        abortSignal: AbortSignal.timeout(timeoutMs),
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
