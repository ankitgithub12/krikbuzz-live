import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import { containsAbuse } from '../../src/domain/wordFilter.js';
import { prisma } from '../../src/lib/prisma.js';
import { resetBreakers } from '../../src/services/gemini.js';
import { gemini } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer()));
afterAll(() => t.stop());
beforeEach(() => {
  resetBreakers();
  gemini.requests.length = 0;
  gemini.reply = ({ prompt }) => ({ json: { decision: prompt.includes('nasty') ? 'BLOCKED' : 'ALLOWED' } });
});

const say = (fan, text) => t.api.post(t.path('/chat')).set(fan.auth).send({ text });
const stored = () => prisma.chatMessage.count({ where: { matchId: t.matchId } });

describe('fan chat', () => {
  it('stores, broadcasts and lists a message', async () => {
    const fan = await t.user({ name: 'Rahul' });
    const socket = io(t.base, { path: '/ws', transports: ['websocket'], query: { matchId: t.matchId } });
    const received = [];
    socket.on('chat', (event) => received.push(event));
    await new Promise((resolve) => socket.on('ready', resolve));

    const res = await say(fan, '  What a fantastic shot!  ');
    expect(res.status).toBe(201);
    expect(res.body.message).toMatchObject({ text: 'What a fantastic shot!', user: { name: 'Rahul' } });
    await waitFor(() => received.length === 1);
    expect(received[0].message.id).toBe(res.body.message.id);

    // Sockets cannot write.
    const before = await stored();
    socket.emit('chat', { text: 'sneaky' });
    await new Promise((resolve) => setTimeout(resolve, 150));
    expect(await stored()).toBe(before);
    socket.close();

    const { messages } = (await t.api.get(t.path('/chat'))).body;
    expect(messages.at(-1).text).toBe('What a fantastic shot!');
    expect(JSON.stringify(messages)).not.toContain('@');
  });

  it('requires login and a sensible length', async () => {
    const fan = await t.user();
    expect((await t.api.post(t.path('/chat')).send({ text: 'hi' })).status).toBe(401);
    expect((await say(fan, '   ')).status).toBe(400);
    expect((await say(fan, 'x'.repeat(281))).status).toBe(400);
  });

  it('allows 5 messages in 10 seconds, even in parallel', async () => {
    const [fan, other] = await Promise.all([t.user(), t.user()]);
    const responses = await Promise.all(Array.from({ length: 9 }, (_, i) => say(fan, `Message ${i}`)));
    expect(responses.filter((r) => r.status === 201)).toHaveLength(5);
    const limited = responses.filter((r) => r.status === 429);
    expect(limited).toHaveLength(4);
    expect(Number(limited[0].headers['retry-after'])).toBeGreaterThan(0);
    expect((await say(other, 'Not affected')).status).toBe(201);
  });
});

describe('moderation', () => {
  it('rejects what Gemini blocks with 422 and stores nothing', async () => {
    const before = await stored();
    const res = await say(await t.user(), 'a nasty remark');
    expect([res.status, res.body.error.code]).toEqual([422, 'MESSAGE_BLOCKED']);
    expect(await stored()).toBe(before);
    expect(gemini.requests[0].generationConfig.responseMimeType).toBe('application/json');
  });

  it('blocks obvious abuse without asking the model', async () => {
    expect((await say(await t.user(), 'you are a b1tch')).status).toBe(422);
    expect(gemini.requests).toHaveLength(0);
  });

  it('treats a prompt refused by Gemini as blocked', async () => {
    gemini.reply = () => ({ raw: { promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } } });
    expect((await say(await t.user(), 'something')).status).toBe(422);
  });

  it.each([
    ['an error', () => ({ status: 500 })],
    ['an unusable reply', () => ({ json: { decision: 'MAYBE' } })],
    ['a timeout', () => new Promise((resolve) => setTimeout(resolve, 2500, { json: { decision: 'ALLOWED' } }))],
  ])('refuses the message when moderation gives %s', async (_name, reply) => {
    gemini.reply = reply;
    const before = await stored();
    const res = await say(await t.user(), 'hello');
    expect([res.status, res.body.error.code]).toEqual([503, 'MODERATION_UNAVAILABLE']);
    expect(await stored()).toBe(before);
  });

  describe('when the main model is down', () => {
    const verdict = ({ prompt }) => ({ json: { decision: prompt.includes('nasty') ? 'BLOCKED' : 'ALLOWED' } });
    const mainDown = (backup = verdict) => (request) =>
      request.model === 'test-main' ? { status: 503 } : backup(request);

    it('lets the backup model decide', async () => {
      gemini.reply = mainDown();
      const fan = await t.user();
      expect((await say(fan, 'hello')).status).toBe(201);
      expect((await say(fan, 'a nasty remark')).status).toBe(422);
    });

    it('does not let a hung main model use up the whole time budget', async () => {
      const hang = () => new Promise((resolve) => setTimeout(resolve, 2500, { status: 503 }));
      gemini.reply = (request) => (request.model === 'test-main' ? hang() : verdict(request));
      expect((await say(await t.user(), 'hello')).status).toBe(201);
    });

    it('retries the backup once', async () => {
      let backupCalls = 0;
      gemini.reply = mainDown((request) => ((backupCalls += 1) === 1 ? { status: 503 } : verdict(request)));
      expect((await say(await t.user(), 'hello')).status).toBe(201);
      expect(backupCalls).toBe(2);
    });

    it('still asks the backup when earlier failures have rested every model', async () => {
      gemini.reply = () => ({ status: 429 });
      const fan = await t.user();
      expect((await say(fan, 'hello')).status).toBe(503);
      gemini.reply = mainDown();
      expect((await say(fan, 'hello again')).status).toBe(201);
    });
  });

  it('sees through disguises but not into innocent words', () => {
    for (const text of ['you are a f u c k i n g idiot', 'u r a b.i.t.c.h', 'FUUUCK', 'f.u.c.k this', 'f u c k', 'b!tch', 'go kill yourself', 'fu\u200bck']) {
      expect(containsAbuse(text), text).toBe(true);
    }
    for (const text of ['Scunthorpe', 'What a class act', 'He was assassinated by that yorker', 'a b c d', 'Shot of the day!']) {
      expect(containsAbuse(text), text).toBe(false);
    }
  });
});
