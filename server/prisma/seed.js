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
  const passwordHash = await bcrypt.hash(password, config.BCRYPT_ROUNDS);
  await prisma.user.upsert({
    where: { email },
    create: { email, passwordHash, name: 'Match Admin', role: 'ADMIN' },
    update: { passwordHash, role: 'ADMIN' },
  });
  return console.log(`Admin ready: ${email}`);
}

if (import.meta.main) {
  await seedDemo();
  console.log('Demo match ready.');
  await seedAdmin();
  await prisma.$disconnect();
  process.exit(0);
}
