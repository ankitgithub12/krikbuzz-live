import { io } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { startTestServer, waitFor } from './helpers.js';

// Read once when the server code is first imported, so it has to be set before that.
vi.hoisted(() => (process.env.WS_MAX_PER_IP = '3'));

let t;
beforeAll(async () => (t = await startTestServer()));
afterAll(() => t.stop());

describe('answers', () => {
  it.each([
    ['predictions', { innings: 1, over: 999, bucket: '0-5' }],
    ['picks', { kind: 'BOUNDARY', innings: 1, ref: 999, choice: 'FOUR' }],
  ])('limits how fast one fan can post %s', async (route, body) => {
    const [fan, other] = [await t.user(), await t.user()];
    const post = (who) => t.api.post(t.path(`/${route}`)).set(who.auth).send(body);
    for (let i = 0; i < 30; i += 1) expect((await post(fan)).status).not.toBe(429);
    const refused = await post(fan);
    expect(refused.status).toBe(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect((await post(other)).status).not.toBe(429);
  });
});

describe('live connections from one address', () => {
  const raw = () =>
    new Promise((resolve) => {
      const ws = new WebSocket(`${t.base.replace('http', 'ws')}/ws?matchId=${t.matchId}`);
      ws.onopen = () => resolve(ws);
      ws.onerror = () => resolve(null);
    });
  const app = () =>
    new Promise((resolve) => {
      const socket = io(t.base, { path: '/ws', transports: ['websocket'], forceNew: true, reconnection: false, query: { matchId: t.matchId } });
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', (error) => {
        socket.close();
        resolve(error.message);
      });
    });

  it('caps both kinds together and frees a place when one closes', async () => {
    const first = await raw();
    const second = await raw();
    const third = await app();
    expect([first, second, third].every((c) => typeof c === 'object' && c)).toBe(true);
    expect(await raw()).toBeNull();
    expect(await app()).toBe('TOO_MANY_CONNECTIONS');

    third.close();
    let again;
    await waitFor(async () => (again = await raw()));
    for (const ws of [first, second, again]) ws.close();
  });
});
