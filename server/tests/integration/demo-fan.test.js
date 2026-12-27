import { afterAll, beforeAll, expect, it } from 'vitest';
import { DEMO_FAN, ensureDemoFan } from '../../prisma/seed.js';
import { prisma } from '../../src/lib/prisma.js';
import { startTestServer } from './helpers.js';

let t;
beforeAll(async () => {
  t = await startTestServer();
});
afterAll(() => t.stop());

const login = () => t.api.post('/api/auth/login').send(DEMO_FAN);

// The README publishes this login, so every deploy has to leave it working.
it('seeds a fan login that works, and repairs it on the next start', async () => {
  await ensureDemoFan();
  const first = await login();
  expect(first.status).toBe(200);
  expect(first.body.user.role).toBe('FAN');

  await prisma.user.update({ where: { email: DEMO_FAN.email }, data: { mutedAt: new Date(), passwordHash: 'broken' } });
  await ensureDemoFan();
  expect((await login()).status).toBe(200);
  expect((await prisma.user.findUnique({ where: { email: DEMO_FAN.email } })).mutedAt).toBeNull();
});
