import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { prisma } from '../../src/lib/prisma.js';
import { startTestServer } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer()));
afterAll(() => t.stop());

const account = () => ({ email: `${randomUUID()}@example.com`, password: 'password123', name: 'Rahul' });

describe('health', () => {
  it('returns exactly {status: ok}', async () => {
    const res = await t.api.get('/api/health');
    expect([res.status, res.body]).toEqual([200, { status: 'ok' }]);
  });
  it('reports dependencies and unknown routes', async () => {
    expect((await t.api.get('/api/ready')).body).toEqual({ database: true, cache: true });
    expect((await t.api.get('/api/nope')).status).toBe(404);
  });
});

describe('authentication', () => {
  it('signs up, hashes the password and logs in', async () => {
    const fan = account();
    const created = await t.api.post('/api/auth/signup').send(fan);
    expect(created.status).toBe(201);
    expect(created.body.token).toEqual(expect.any(String));
    expect(created.body.user).toMatchObject({ email: fan.email, name: 'Rahul', role: 'FAN' });
    expect(JSON.stringify(created.body)).not.toMatch(/password/i);

    const stored = await prisma.user.findUnique({ where: { email: fan.email } });
    expect(stored.passwordHash).toMatch(/^\$2b\$/);

    const login = await t.api.post('/api/auth/login').send({ email: fan.email.toUpperCase(), password: fan.password });
    expect(login.status).toBe(200);
    expect(login.body.user.id).toBe(created.body.user.id);
  });

  it('rejects duplicates, bad credentials and invalid input', async () => {
    const fan = account();
    await t.api.post('/api/auth/signup').send(fan);
    expect((await t.api.post('/api/auth/signup').send(fan)).status).toBe(409);
    expect((await t.api.post('/api/auth/login').send({ ...fan, password: 'wrong-one' })).status).toBe(401);
    expect((await t.api.post('/api/auth/login').send(account())).status).toBe(401);
    for (const bad of [{ email: 'nope' }, { password: 'short' }, { name: '' }, { email: undefined }]) {
      expect((await t.api.post('/api/auth/signup').send({ ...account(), ...bad })).status).toBe(400);
    }
    expect((await t.api.post('/api/auth/login').type('json').send('{broken')).status).toBe(400);
  });

  it('ends the session on logout', async () => {
    const fan = await t.user();
    expect((await t.api.get('/api/auth/me').set(fan.auth)).status).toBe(200);
    expect((await t.api.post('/api/auth/logout').set(fan.auth)).status).toBe(204);
    expect((await t.api.get('/api/auth/me').set(fan.auth)).status).toBe(401);
  });

  it('rejects missing, forged and unsigned tokens', async () => {
    const fan = await t.user();
    const forged = jwt.sign({ role: 'ADMIN' }, 'another-secret-another-secret-another', { subject: fan.id });
    const unsigned = jwt.sign({}, '', { subject: fan.id, algorithm: 'none' });
    for (const header of ['', 'Bearer nope', `Bearer ${forged}`, `Bearer ${unsigned}`]) {
      expect((await t.api.get('/api/auth/me').set('Authorization', header)).status).toBe(401);
    }
  });
});

describe('role-based authorization', () => {
  it('ignores a role sent at signup', async () => {
    const res = await t.api.post('/api/auth/signup').send({ ...account(), role: 'ADMIN' });
    expect(res.body.user.role).toBe('FAN');
    const denied = await t.api.post(t.path('/simulate')).set('Authorization', `Bearer ${res.body.token}`).send({ role: 'ADMIN' });
    expect(denied.status).toBe(403);
  });

  it('lets only admins control the simulator', async () => {
    expect((await t.api.post(t.path('/simulate'))).status).toBe(401);
    const admin = await t.user({ role: 'ADMIN' });
    const send = (body) => t.api.post(t.path('/simulate')).set(admin.auth).send(body);

    expect((await send({ action: 'pause' })).body.simulator.status).toBe('PAUSED');
    expect(await t.engine.bowl({ onlyIfRunning: true })).toBeNull();
    // No body at all means "start".
    expect((await t.api.post(t.path('/simulate')).set(admin.auth)).body.simulator.status).toBe('LIVE');
    expect((await send({ action: 'bowl', outcome: 'SIX' })).body.ball.runs).toBe(6);
    expect((await send({ action: 'explode' })).status).toBe(400);
  });

  it('applies a demotion immediately, without a new token', async () => {
    const admin = await t.user({ role: 'ADMIN' });
    await prisma.user.update({ where: { id: admin.id }, data: { role: 'FAN' } });
    expect((await t.api.post(t.path('/simulate')).set(admin.auth)).status).toBe(403);
  });
});
