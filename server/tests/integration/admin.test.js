import { io } from 'socket.io-client';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { resetBreakers } from '../../src/services/gemini.js';
import { gemini } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
let admin;
beforeAll(async () => {
  t = await startTestServer();
  admin = await t.user({ role: 'ADMIN', name: 'The Admin' });
});
afterAll(() => t.stop());
beforeEach(() => {
  resetBreakers();
  gemini.reply = () => ({ json: { decision: 'ALLOWED' } });
});

const say = (who, text = 'hello') => t.api.post(t.path('/chat')).set(who.auth).send({ text });
const mute = (who, id, muted = true) => t.api.put(`/api/admin/users/${id}/mute`).set(who.auth).send({ muted });
const remove = (who, id, matchId = t.matchId) => t.api.delete(`/api/admin/matches/${matchId}/messages/${id}`).set(who.auth);
const overview = async () => (await t.api.get(`/api/admin/matches/${t.matchId}/overview`).set(admin.auth)).body;

it('turns away fans and visitors from every admin request', async () => {
  const fan = await t.user();
  const requests = [
    ['get', `/api/admin/matches/${t.matchId}/overview`],
    ['get', '/api/admin/users'],
    ['put', `/api/admin/users/${fan.id}/mute`],
    ['delete', `/api/admin/matches/${t.matchId}/messages/${fan.id}`],
    ['put', `/api/admin/matches/${t.matchId}/speed`],
  ];
  for (const [method, url] of requests) {
    expect((await t.api[method](url).set(fan.auth)).status, url).toBe(403);
    expect((await t.api[method](url)).status, url).toBe(401);
  }
});

describe('moderating', () => {
  it('stops a muted fan chatting, but not playing, until unmuted', async () => {
    const fan = await t.user();
    expect((await mute(admin, fan.id)).status).toBe(200);
    const refused = await say(fan);
    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('MUTED');
    const prediction = await t.api.post(t.path('/predictions')).set(fan.auth).send({ innings: 1, over: 1, bucket: '0-5' });
    expect(prediction.status).toBe(201);
    await mute(admin, fan.id, false);
    expect((await say(fan)).status).toBe(201);
  });

  it('does not let an admin mute an admin, or a fan who does not exist', async () => {
    const other = await t.user({ role: 'ADMIN' });
    expect((await mute(admin, admin.id)).status).toBe(403);
    expect((await mute(admin, other.id)).status).toBe(403);
    expect((await mute(admin, '00000000-0000-0000-0000-000000000000')).status).toBe(404);
    expect((await mute(admin, 'not-an-id')).status).toBe(404);
  });

  it('removes a message from the list and from screens already open', async () => {
    const fan = await t.user();
    const { message } = (await say(fan, 'remove me')).body;
    const socket = io(t.base, { path: '/ws', transports: ['websocket'], query: { matchId: t.matchId } });
    const removed = [];
    socket.on('chat-removed', (event) => removed.push(event.messageId));
    await new Promise((resolve) => socket.on('ready', resolve));

    expect((await remove(admin, message.id, 'another-match')).status).toBe(404);
    expect((await remove(admin, message.id)).status).toBe(200);
    await waitFor(() => removed.includes(message.id));
    socket.close();
    const { messages } = (await t.api.get(t.path('/chat'))).body;
    expect(messages.map((m) => m.id)).not.toContain(message.id);
    expect((await remove(admin, message.id)).status).toBe(404);
  });
});

describe('looking around', () => {
  // The admin login is published in the README, so nothing here may reveal an address.
  it('finds fans by name or full email, hiding addresses and password data', async () => {
    const fan = await t.user({ name: 'Zebedee Quill' });
    await mute(admin, fan.id);
    const search = async (term) => (await t.api.get('/api/admin/users').query({ search: term }).set(admin.auth)).body.users;
    for (const term of ['zebedee', fan.email.toUpperCase()]) {
      const users = await search(term);
      const hidden = `${fan.email[0]}***@${fan.email.split('@')[1]}`;
      expect(users.find((u) => u.id === fan.id)).toMatchObject({ name: 'Zebedee Quill', email: hidden, role: 'FAN', muted: true });
      expect(JSON.stringify(users)).not.toContain(fan.email);
      expect(JSON.stringify(users)).not.toMatch(/password/i);
    }
    // Part of an address must find nothing, or it could be guessed letter by letter.
    expect((await search(fan.email.slice(0, 13))).map((u) => u.id)).not.toContain(fan.id);
    const { users } = (await t.api.get('/api/admin/users').set(admin.auth)).body;
    expect(users.length).toBeLessThanOrEqual(50);
  });

  it('counts this match and says when chat is being refused', async () => {
    await say(await t.user(), 'count me');
    const before = await overview();
    expect(before).toMatchObject({ online: expect.any(Number), chat: 'ok', answeredBy: 'gemini' });
    expect(before.fans).toBeGreaterThan(0);
    expect(before.messages).toBeGreaterThan(0);
    expect(before.predictions).toEqual(expect.any(Number));

    gemini.reply = () => ({ status: 500 });
    expect((await say(await t.user())).status).toBe(503);
    expect((await overview()).chat).toBe('refusing');
  });
});

describe('ball speed', () => {
  const speed = (ballIntervalMs) => t.api.put(`/api/admin/matches/${t.matchId}/speed`).set(admin.auth).send({ ballIntervalMs });

  it('is stored for every server, within sensible limits', async () => {
    expect((await speed(2000)).status).toBe(200);
    expect((await prisma.match.findUnique({ where: { id: t.matchId } })).ballIntervalMs).toBe(2000);
    expect((await overview()).ballIntervalMs).toBe(2000);
    expect(await t.engine.interval()).toBe(2000);
    for (const bad of [500, 3001, 'fast', 1500.5]) expect((await speed(bad)).status, String(bad)).toBe(400);
    await speed(null);
    expect(await t.engine.interval()).toBe(2500);
  });

  // The contract asks for a ball at least every 3 seconds, whatever was stored earlier.
  it('never leaves more than 3 seconds between balls', async () => {
    await prisma.match.update({ where: { id: t.matchId }, data: { ballIntervalMs: 10_000 } });
    expect(await t.engine.interval()).toBe(3000);
    expect((await overview()).ballIntervalMs).toBe(3000);
    await speed(null);
  });
});
