import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { afterAll } from 'vitest';
import { TEST_ENV } from './env.js';

/**
 * A local HTTP server that speaks Gemini's wire format, so tests exercise the
 * real SDK, timeouts and error handling without calling Google.
 * Tests set `gemini.reply` to a function of ({model, prompt, system}).
 */
export const gemini = { reply: () => ({ status: 503 }), requests: [] };

const server = http.createServer((req, res) => {
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', async () => {
    const body = JSON.parse(raw);
    const request = {
      model: req.url.match(/models\/([^:]+):/)?.[1],
      prompt: body.contents[0].parts[0].text,
      system: body.systemInstruction?.parts?.[0]?.text,
      generationConfig: body.generationConfig,
    };
    gemini.requests.push(request);
    const { status = 200, json, raw: rawBody } = await gemini.reply(request);
    res.writeHead(status, { 'content-type': 'application/json' });
    if (status !== 200) return res.end(JSON.stringify({ error: { code: status, message: 'stub error', status: 'ERR' } }));
    return res.end(
      JSON.stringify(rawBody ?? { candidates: [{ content: { role: 'model', parts: [{ text: JSON.stringify(json) }] } }] }),
    );
  });
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

Object.assign(process.env, TEST_ENV, {
  GEMINI_BASE_URL: `http://127.0.0.1:${server.address().port}`,
  // Files run in parallel, so each gets its own keys, channels and queue.
  REDIS_PREFIX: `test-${randomUUID().slice(0, 8)}`,
});

afterAll(() => server.close());
