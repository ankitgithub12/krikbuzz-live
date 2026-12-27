/** Idempotent: creates the demo match and, if configured, the admin account. */
import bcrypt from 'bcrypt';
import { config } from '../src/config.js';
import { DEMO_MATCH, TEAMS } from '../src/data/demo.js';
import { prisma } from '../src/lib/prisma.js';

export async function seedDemo() {
  for (const { players, ...team } of TEAMS) {
    await prisma.team.upsert({ where: { id: team.id }, create: team, update: team });
    for (const player of players) {
      const data = { ...player, teamId: team.id };
      await prisma.player.upsert({ where: { id: player.id }, create: data, update: data });
    }
  }
  const { id, ...details } = DEMO_MATCH;
  await prisma.match.upsert({ where: { id }, create: DEMO_MATCH, update: details });
}

async function seedAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !password) return console.log('ADMIN_EMAIL or ADMIN_PASSWORD not set, no admin created.');
  if (password.length < 8) throw new Error('ADMIN_PASSWORD must have at least 8 characters.');
  await ensureAdmin({ email, password });
  return console.log(`Admin ready: ${email}`);
}

/** The login published in the README, so it is put right again on every start. */
export const DEMO_FAN = { email: 'demo.fan@example.com', password: 'krikbuzz-demo-fan' };

export async function ensureDemoFan() {
  const { email, password } = DEMO_FAN;
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
  const fan = { passwordHash, name: 'Demo Fan', role: 'FAN', mutedAt: null };
  await prisma.user.upsert({ where: { email }, create: { email, ...fan }, update: fan });
}

export async function ensureAdmin({ email, password }) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing?.role === 'ADMIN' && (await bcrypt.compare(password, existing.passwordHash))) return;
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
  await prisma.user.upsert({
    where: { email },
    create: { email, passwordHash, name: 'Match Admin', role: 'ADMIN' },
    // Whoever registered this address first must not stay signed in as admin.
    update: { passwordHash, role: 'ADMIN', passwordChangedAt: new Date() },
  });
}

if (import.meta.main) {
  await seedDemo();
  console.log('Demo match ready.');
  await seedAdmin();
  await ensureDemoFan();
  console.log(`Demo fan ready: ${DEMO_FAN.email}`);
  await prisma.$disconnect();
  process.exit(0);
}
