import { generateKeyPairSync, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { idToken, outbox } from '../setup.js';
import { startTestServer, waitFor } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer()));
afterAll(() => t.stop());

const forgot = (email) => t.api.post('/api/auth/forgot').send({ email });
const reset = (token, password) => t.api.post('/api/auth/reset').send({ token, password });
const login = (email, password) => t.api.post('/api/auth/login').send({ email, password });
const me = (token) => t.api.get('/api/auth/me').set('Authorization', `Bearer ${token}`);
const google = (claims, options) => t.api.post('/api/auth/oauth').send({ provider: 'google', idToken: idToken(claims, options) });
const tokenFor = async (email) => {
  const mail = await waitFor(() => outbox.mail.findLast((m) => m.to.includes(email)));
  return mail.text.match(/token=([\w-]+)/)[1];
};

describe('password reset', () => {
  it('emails a link that works once and ends older sessions', async () => {
    const fan = await t.user();
    expect((await forgot(fan.email)).status).toBe(202);
    const token = await tokenFor(fan.email);
    expect(outbox.mail.at(-1).text).toContain('http://app.test/reset-password?token=');

    const done = await reset(token, 'a-new-password');
    expect(done.status).toBe(200);
    expect((await me(done.body.token)).status).toBe(200);
    expect((await me(fan.token)).status).toBe(401);
    expect((await login(fan.email, 'password123')).status).toBe(401);
    expect((await login(fan.email, 'a-new-password')).status).toBe(200);
    expect((await reset(token, 'another-password')).body.error.code).toBe('RESET_EXPIRED');
  });

  it('answers the same for an unknown address and sends nothing', async () => {
    const before = outbox.mail.length;
    expect((await forgot(`${randomUUID()}@example.com`)).status).toBe(202);
    expect(outbox.mail).toHaveLength(before);
  });
});

describe('sign in with Google', () => {
  it('says which providers are set up', async () => {
    expect((await t.api.get('/api/auth/providers')).body).toEqual({ google: 'test-google-client', apple: null, reset: true });
  });

  it('creates an account once and returns to it', async () => {
    const email = `${randomUUID()}@example.com`;
    const first = await google({ email, name: 'Meera' });
    expect([first.status, first.body.user.name]).toEqual([200, 'Meera']);
    expect((await google({ email })).body.user.id).toBe(first.body.user.id);
  });

  it('refuses tokens that are forged, for another app or unverified', async () => {
    const email = `${randomUUID()}@example.com`;
    const stranger = generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey;
    for (const res of [
      await google({ email }, { key: stranger }),
      await google({ email, aud: 'someone-else' }),
      await google({ email, email_verified: false }),
      await google({ email, exp: 1 }),
    ]) expect(res.status).toBe(401);
  });

  it('takes an account back from whoever registered the address without proving it', async () => {
    const squatter = await t.user();
    const owner = await google({ email: squatter.email });
    expect(owner.body.user.id).toBe(squatter.id);
    expect((await me(squatter.token)).status).toBe(401);
    expect((await login(squatter.email, 'password123')).status).toBe(401);
    expect((await me(owner.body.token)).status).toBe(200);
  });
});
