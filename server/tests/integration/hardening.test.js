import { randomUUID } from 'node:crypto';
import http from 'node:http';
import bcrypt from 'bcrypt';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ensureAdmin } from '../../prisma/seed.js';
import { prisma } from '../../src/lib/prisma.js';
import { idToken } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer()), 60_000);
afterAll(() => t.stop());

const statuses = (results) => [...new Set(results.map((r) => r.status))];

describe('many requests at once', () => {
  it('takes every answer when a crowd picks in the same moment', async () => {
    const fans = [];
    for (let i = 0; i < 40; i += 1) fans.push(await t.user());
    const { innings, ref } = (await t.api.get(t.path('/questions'))).body.questions.find((q) => q.kind === 'BOUNDARY');
    const results = await Promise.all(
      fans.map((f) => t.api.post(t.path('/picks')).set(f.auth).send({ kind: 'BOUNDARY', innings, ref, choice: 'FOUR' })),
    );
    expect(statuses(results)).toEqual([201]);
  }, 30_000);

  it('signs a new Google fan in from several tabs at once', async () => {
    const email = `${randomUUID()}@example.com`;
    const results = await Promise.all(
      Array.from({ length: 6 }, () => t.api.post('/api/auth/oauth').send({ provider: 'google', idToken: idToken({ email }) })),
    );
    expect(statuses(results)).toEqual([200]);
    expect(new Set(results.map((r) => r.body.user.id)).size).toBe(1);
  });
});

describe('hostile input', () => {
  it('refuses NUL characters instead of failing', async () => {
    const fan = await t.user();
    const results = [
      await t.api.post(t.path('/chat')).set(fan.auth).send({ text: 'a\u0000b' }),
      await t.api.post('/api/auth/signup').send({ email: `${randomUUID()}@example.com`, password: 'password123', name: 'a\u0000b' }),
      await t.api.get('/api/matches/%00'),
    ];
    expect(results.map((r) => r.status)).toEqual([400, 400, 400]);
  });

  it('survives a malformed WebSocket upgrade', async () => {
    const { port } = new URL(t.base);
    const answer = await new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port, path: '//', headers: { Connection: 'Upgrade', Upgrade: 'websocket' } });
      req.on('response', (res) => resolve(res.statusCode));
      req.on('error', (error) => resolve(error.code));
      req.end();
    });
    expect(answer).toBe(400);
  }, 5_000);

  it('keeps only a few alert subscriptions per fan', async () => {
    const fan = await t.user();
    const endpoint = (i) => `https://fcm.googleapis.com/fcm/send/${t.matchId}-${i}`;
    // All alerts off: a wake-up from another test file would reach the real push service.
    const off = { reminders: false, wickets: false, ranks: false };
    for (let i = 0; i < 8; i += 1) await t.api.post('/api/push/subscribe').set(fan.auth).send({ endpoint: endpoint(i), ...off });
    const rows = await prisma.pushSubscription.findMany({ where: { userId: fan.id } });
    expect(rows).toHaveLength(5);
    expect(rows.map((r) => r.endpoint)).toContain(endpoint(7));
    await prisma.pushSubscription.deleteMany({ where: { userId: fan.id } });
  });
});

describe('the admin account', () => {
  it('ends old sessions when an existing account is made admin', async () => {
    const squatter = await t.user();
    await ensureAdmin({ email: squatter.email, password: 'the-real-admin-password' });
    const res = await t.api.post(t.path('/simulate')).set(squatter.auth).send({ action: 'pause' });
    expect(res.status).toBe(401);
  });

  it('keeps the admin logged in when the seed runs again', async () => {
    const email = `${randomUUID()}@example.com`;
    await ensureAdmin({ email, password: 'the-real-admin-password' });
    const { token } = (await t.api.post('/api/auth/login').send({ email, password: 'the-real-admin-password' })).body;
    await ensureAdmin({ email, password: 'the-real-admin-password' });
    expect((await t.api.get('/api/auth/me').set('Authorization', `Bearer ${token}`)).status).toBe(200);
    expect(await bcrypt.compare('the-real-admin-password', (await prisma.user.findUnique({ where: { email } })).passwordHash)).toBe(true);
  });
});

it('tells subscribers when their rank changes', async () => {
  const fan = await t.user();
  await t.api.post(t.path('/predictions')).set(fan.auth).send({ innings: 1, over: 1, bucket: '0-5' });
  const endpoint = `${process.env.STUB_URL}/push/${t.matchId}-rank`;
  await prisma.pushSubscription.create({ data: { endpoint, userId: fan.id, ranks: true, reminders: false, wickets: false, lastRank: 99 } });
  await t.bowlMany(Array(6).fill('DOT'));
  await waitFor(async () => (await prisma.pushSubscription.findUnique({ where: { endpoint } })).pending?.title === 'You moved up');
});
