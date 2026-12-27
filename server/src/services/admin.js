import { z } from 'zod';
import { config, MAX_BALL_INTERVAL_MS } from '../config.js';
import { ApiError, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { publish } from '../realtime/bus.js';
import { answeredBy } from './gemini.js';
import { getMatchOrThrow } from './matches.js';
import { chatStatus } from './moderation.js';
import { countOnline } from './presence.js';

const USERS_SHOWN = 50;
const uuid = z.string().uuid();
const idOr404 = (id, what) => {
  if (!uuid.safeParse(id).success) throw notFound(what);
  return id;
};

export async function getOverview(matchId) {
  const match = await getMatchOrThrow(matchId);
  const [fans, online, messages, predictions] = await Promise.all([
    prisma.user.count({ where: { role: 'FAN' } }),
    countOnline(matchId),
    prisma.chatMessage.count({ where: { matchId } }),
    prisma.prediction.count({ where: { matchId } }),
  ]);
  return {
    fans,
    online,
    messages,
    predictions,
    // What this server process last saw, so it starts as unknown after a restart.
    chat: chatStatus(),
    answeredBy: answeredBy(),
    ballIntervalMs: Math.min(match.ballIntervalMs ?? config.BALL_INTERVAL_MS, MAX_BALL_INTERVAL_MS),
  };
}

/** a***@example.com: enough to tell accounts apart, not enough to write to anyone. */
const maskEmail = (email) => email.replace(/^(.).*@/, '$1***@');

export async function listUsers(search) {
  const name = { contains: search, mode: 'insensitive' };
  // Addresses match only in full, so a hidden one cannot be guessed letter by letter.
  const email = { equals: search, mode: 'insensitive' };
  const users = await prisma.user.findMany({
    where: search ? { OR: [{ name }, { email }] } : undefined,
    orderBy: { createdAt: 'desc' },
    take: USERS_SHOWN,
    select: { id: true, name: true, email: true, role: true, createdAt: true, mutedAt: true },
  });
  return users.map(({ mutedAt, email: address, ...user }) => ({ ...user, email: maskEmail(address), muted: mutedAt !== null }));
}

export async function setMuted(userId, muted) {
  const user = await prisma.user.findUnique({ where: { id: idOr404(userId, 'User') }, select: { role: true } });
  if (!user) throw notFound('User');
  if (user.role === 'ADMIN') throw new ApiError(403, 'FORBIDDEN', 'Admins cannot be muted.');
  await prisma.user.update({ where: { id: userId }, data: { mutedAt: muted ? new Date() : null } });
}

export async function removeMessage(matchId, messageId) {
  const { count } = await prisma.chatMessage.deleteMany({ where: { id: idOr404(messageId, 'Message'), matchId } });
  if (count === 0) throw notFound('Message');
  await publish(matchId, { type: 'chat-removed', matchId, messageId });
}

export async function setBallSpeed(matchId, ballIntervalMs) {
  await getMatchOrThrow(matchId);
  await prisma.match.update({ where: { id: matchId }, data: { ballIntervalMs } });
}
