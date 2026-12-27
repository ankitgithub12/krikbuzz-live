import http from 'node:http';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { afterAll } from 'vitest';
import { TEST_ENV } from './env.js';

/**
 * A local HTTP server that speaks Gemini's wire format, so tests exercise the
 * real SDK, timeouts and error handling without calling Google.
 * Tests set `gemini.reply` to a function of ({model, prompt, system}).
 */
export const gemini = { reply: () => ({ status: 503 }), requests: [] };
/** The backup provider, which speaks the OpenAI wire format. */
export const openrouter = { reply: () => ({ status: 503 }), requests: [] };

/** Stand-ins for the mail API, Google's signing keys and a browser push service. */
export const outbox = { mail: [], pushes: [] };
const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
/** An ID token as Google would issue it. */
export function idToken(claims, { key = rsa.privateKey } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const body = `${encode({ alg: 'RS256', kid: 'test-key-1', typ: 'JWT' })}.${encode({
    iss: 'https://accounts.google.com', aud: 'test-google-client', iat: now, exp: now + 300, email_verified: true, ...claims,
  })}`;
  return `${body}.${sign('RSA-SHA256', Buffer.from(body), key).toString('base64url')}`;
}

const server = http.createServer((req, res) => {
  let raw = '';
  if (req.url === '/jwks') {
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify({ keys: [{ ...rsa.publicKey.export({ format: 'jwk' }), kid: 'test-key-1' }] }));
  }
  if (req.url.startsWith('/push/')) {
    outbox.pushes.push({ url: req.url, headers: req.headers });
    res.writeHead(req.url.endsWith('-gone') ? 410 : 201);
    return res.end();
  }
  if (req.url === '/emails') {
    req.on('data', (chunk) => (raw += chunk));
    return req.on('end', () => {
      outbox.mail.push(JSON.parse(raw));
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{}');
    });
  }
  if (req.url === '/openrouter/chat/completions') {
    req.on('data', (chunk) => (raw += chunk));
    return req.on('end', async () => {
      const body = JSON.parse(raw);
      const [system, user] = body.messages;
      const request = { model: body.model, system: system.content, prompt: user.content, key: req.headers.authorization };
      openrouter.requests.push(request);
      const { status = 200, json, finish = 'stop' } = await openrouter.reply(request);
      res.writeHead(status, { 'content-type': 'application/json' });
      if (status !== 200) return res.end(JSON.stringify({ error: { code: status, message: 'stub error' } }));
      // Some models wrap JSON in a code fence even when asked not to.
      const content = `\u0060\u0060\u0060json\n${JSON.stringify(json)}\n\u0060\u0060\u0060`;
      return res.end(JSON.stringify({ choices: [{ finish_reason: finish, message: { role: 'assistant', content } }] }));
    });
  }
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
  MAIL_API_URL: `http://127.0.0.1:${server.address().port}/emails`,
  GOOGLE_JWKS_URL: `http://127.0.0.1:${server.address().port}/jwks`,
  STUB_URL: `http://127.0.0.1:${server.address().port}`,
  // Files run in parallel, so each gets its own keys, channels and queue.
  REDIS_PREFIX: `test-${randomUUID().slice(0, 8)}`,
});

afterAll(() => server.close());
