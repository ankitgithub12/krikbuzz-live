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

export const isAiConfigured = () => client !== null || Boolean(config.OPENROUTER_API_KEY);

/** After repeated failures, skip a model for a while instead of making every caller wait. */
const breakers = new Map();
const FAILURES_TO_OPEN = 3;
const COOL_DOWN_MS = 30_000;

export const resetBreakers = () => breakers.clear();

let lastAnswered = null;
/** Which provider gave the latest usable reply, or null if none has yet. */
export const answeredBy = () => lastAnswered;

function recordFailure(model, error) {
  const breaker = breakers.get(model) ?? { failures: 0, openUntil: 0 };
  breaker.failures += 1;
  // A bad key or an empty balance will not mend between one message and the next.
  if ([401, 402, 403, 429].includes(error.status) || breaker.failures >= FAILURES_TO_OPEN) {
    breaker.openUntil = Date.now() + COOL_DOWN_MS;
    breaker.failures = 0;
  }
  breakers.set(model, breaker);
}

/** Answers a fan is waiting for: the main model, then the lighter one twice. */
export const withBackup = () => [config.GEMINI_MODEL, config.GEMINI_COMMENTARY_MODEL, config.GEMINI_COMMENTARY_MODEL];

const isResting = (model) => (breakers.get(model)?.openUntil ?? 0) > Date.now();

/**
 * Ask for JSON and validate it: Gemini first, then OpenRouter if it has a key.
 * What Gemini's safety filter refuses is not offered to anyone else.
 *
 * @param {object} request
 * @param {string|string[]} request.model one model, or several to try in order
 *   within a single GEMINI_TIMEOUT_MS
 * @param {import('zod').ZodType} request.output validates the parsed response
 * @param {object} request.schema JSON schema sent to the model
 */
export async function generateJson({ model, ...request }) {
  if (!config.OPENROUTER_API_KEY) return askGemini(model, request);
  try {
    return await askGemini(model, request);
  } catch (error) {
    if (!(error instanceof AiUnavailableError)) throw error;
    return askOpenRouter(request);
  }
}

async function askGemini(model, request) {
  if (!client) throw new AiUnavailableError('GEMINI_API_KEY is not set');
  const models = [model].flat();
  const deadline = Date.now() + config.GEMINI_TIMEOUT_MS;
  let failure = new AiUnavailableError(`${models.at(-1)} is cooling down`);

  for (const [index, name] of models.entries()) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    // With another provider waiting, there is no need to try a resting model.
    const lastResort = !config.OPENROUTER_API_KEY && models.length > 1 && index === models.length - 1;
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
    lastAnswered = 'gemini';
    return value;
  } catch {
    recordFailure(model, {});
    throw new AiUnavailableError('Gemini returned an unusable response');
  }
}

/** OpenRouter speaks the OpenAI chat format. */
async function askOpenRouter(request) {
  // Free models now and then send back nothing usable, so ask once more. Both share one time limit.
  const signal = AbortSignal.timeout(config.GEMINI_TIMEOUT_MS);
  try {
    return await postToOpenRouter(request, signal);
  } catch (error) {
    if (!(error instanceof AiUnavailableError) || signal.aborted) throw error;
    return postToOpenRouter(request, signal);
  }
}

async function postToOpenRouter({ system, prompt, schema, output }, signal) {
  const model = config.OPENROUTER_MODEL;
  const name = `openrouter:${model}`;
  if (isResting(name)) throw new AiUnavailableError(`${name} is cooling down`);
  let choice;
  try {
    const response = await fetch(`${config.OPENROUTER_BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${config.OPENROUTER_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        messages: [
          // The schema is repeated in words for models that ignore response_format.
          { role: 'system', content: `${system}\nReply with JSON only, matching this schema: ${JSON.stringify(schema)}` },
          { role: 'user', content: prompt },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'reply', schema } },
        max_tokens: 1000,
      }),
      signal,
    });
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
    [choice] = (await response.json()).choices;
  } catch (error) {
    recordFailure(name, error);
    logger.warn({ model, status: error.status, err: error.message?.slice(0, 200) }, 'openrouter request failed');
    throw new AiUnavailableError('OpenRouter request failed');
  }
  if (choice?.finish_reason === 'content_filter') throw new AiBlockedError('content_filter');
  try {
    const text = choice.message.content.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
    const value = output.parse(JSON.parse(text));
    breakers.delete(name);
    lastAnswered = 'openrouter';
    return value;
  } catch {
    recordFailure(name, {});
    throw new AiUnavailableError('OpenRouter returned an unusable response');
  }
}
