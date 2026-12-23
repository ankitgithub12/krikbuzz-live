import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { DEMO_MATCH } from '../../src/data/demo.js';
import { prisma } from '../../src/lib/prisma.js';
import { createServer } from '../../src/server.js';

/** Start a real server on a free port with its own match. The engine only bowls when told to. */
export async function startTestServer({ oversPerInnings = 20, simulatorStatus = 'RUNNING' } = {}) {
  const matchId = `test-${randomUUID()}`;
  await prisma.match.create({ data: { ...DEMO_MATCH, id: matchId, oversPerInnings, simulatorStatus } });
  const server = await createServer({ runEngine: false });
  const port = await server.listen(0);
  const base = `http://127.0.0.1:${port}`;
  const engine = server.engines.get(matchId);

  return {
    ...server,
    matchId,
    engine,
    base,
    api: request(base),
    path: (suffix = '') => `/api/matches/${matchId}${suffix}`,
    bowl: (outcome) => engine.bowl({ outcome }),
    async bowlMany(outcomes) {
      const events = [];
      for (const outcome of outcomes) events.push(await engine.bowl({ outcome }));
      return events;
    },
    async user({ role = 'FAN', name = 'Test Fan' } = {}) {
      const email = `${randomUUID()}@example.com`;
      const res = await request(base).post('/api/auth/signup').send({ email, password: 'password123', name });
      if (role === 'ADMIN') await prisma.user.update({ where: { email }, data: { role } });
      return { ...res.body.user, email, token: res.body.token, auth: { Authorization: `Bearer ${res.body.token}` } };
    },
    async stop() {
      await server.close();
      await prisma.match.delete({ where: { id: matchId } });
    },
  };
}

export async function waitFor(check, timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await check();
    if (value) return value;
    if (Date.now() > deadline) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
