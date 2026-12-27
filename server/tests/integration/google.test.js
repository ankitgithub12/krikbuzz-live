import { afterAll, beforeAll, expect, it } from 'vitest';
import { startTestServer } from './helpers.js';

let t;
beforeAll(async () => (t = await startTestServer()));
afterAll(() => t.stop());

it('tells Google which site is asking, so its sign-in button works', async () => {
  const res = await t.api.get('/api/health');
  expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin');
  expect(res.headers['content-security-policy']).toContain('https://accounts.google.com');
});
