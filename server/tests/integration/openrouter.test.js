import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetBreakers } from '../../src/services/gemini.js';
import { gemini, openrouter } from '../setup.js';
import { startTestServer } from './helpers.js';

// Read when the server code is first imported, so it has to be set before that.
vi.hoisted(() => {
  process.env.OPENROUTER_API_KEY = 'router-key';
  process.env.OPENROUTER_MODEL = 'test-router';
  process.env.OPENROUTER_BASE_URL = `${process.env.STUB_URL}/openrouter`;
});

let t;
beforeAll(async () => (t = await startTestServer()));
afterAll(() => t.stop());
beforeEach(() => {
  resetBreakers();
  gemini.requests.length = 0;
  openrouter.requests.length = 0;
  gemini.reply = () => ({ status: 402 });
  openrouter.reply = ({ prompt }) => ({ json: { decision: prompt.includes('nasty') ? 'BLOCKED' : 'ALLOWED' } });
});

const say = async (text) => t.api.post(t.path('/chat')).set((await t.user()).auth).send({ text });

describe('when Gemini cannot be used', () => {
  it('moderates chat through OpenRouter instead', async () => {
    expect((await say('lovely cover drive')).status).toBe(201);
    expect((await say('you nasty lot')).status).toBe(422);
    expect(openrouter.requests[0]).toMatchObject({ model: 'test-router', key: 'Bearer router-key' });
    expect(openrouter.requests[0].system).toContain('moderate');
  });

  it('stops asking a model that is out of credit for a while', async () => {
    await say('one');
    gemini.requests.length = 0;
    expect((await say('two')).status).toBe(201);
    expect(gemini.requests).toHaveLength(0);
  });

  it('answers questions through OpenRouter', async () => {
    await t.bowl('FOUR');
    openrouter.reply = () => ({ json: { answerable: true, answer: 'Answered by the backup provider.' } });
    const fan = await t.user();
    const res = await t.api.post(t.path('/ask')).set(fan.auth).send({ question: 'Who has batted best?' });
    expect(res.body.answer).toBe('Answered by the backup provider.');
  });

  it('asks once more when the reply comes back empty', async () => {
    openrouter.reply = () => (openrouter.requests.length === 1 ? { json: {} } : { json: { decision: 'ALLOWED' } });
    expect((await say('hello there')).status).toBe(201);
    expect(openrouter.requests).toHaveLength(2);
  });

  it('refuses the message when both providers fail', async () => {
    openrouter.reply = () => ({ status: 500 });
    expect((await say('hello')).status).toBe(503);
  });

  it('blocks what the backup provider filters', async () => {
    openrouter.reply = () => ({ finish: 'content_filter', json: {} });
    expect((await say('hmm')).status).toBe(422);
  });
});

it('leaves OpenRouter alone while Gemini works, and after Gemini blocks', async () => {
  gemini.reply = () => ({ json: { decision: 'BLOCKED' } });
  expect((await say('something')).status).toBe(422);
  expect(openrouter.requests).toHaveLength(0);
});
