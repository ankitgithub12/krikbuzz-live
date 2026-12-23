import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { TEST_ENV } from './env.js';

/** Create and migrate the test database, then add the demo teams. */
export default async function setup() {
  const cwd = path.resolve(import.meta.dirname, '..');
  const result = spawnSync(process.execPath, ['scripts/prisma.js', 'migrate', 'deploy'], {
    cwd,
    env: { ...process.env, ...TEST_ENV },
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(`Test database setup failed. Is \`npm run infra:up\` running?\n${result.stderr}`);
  Object.assign(process.env, TEST_ENV);
  const { seedDemo } = await import('../prisma/seed.js');
  await seedDemo();
  const { prisma } = await import('../src/lib/prisma.js');
  const { redis } = await import('../src/lib/redis.js');
  await prisma.$disconnect();
  await redis.quit();
}
