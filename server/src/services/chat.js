import { ApiError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { publish } from '../realtime/bus.js';
import { getMatchOrThrow } from './matches.js';
import { moderate } from './moderation.js';

export const CHAT_LIMIT = { limit: 5, windowMs: 10_000 };

const view = ({ id, matchId, text, createdAt, user }) => ({ id, matchId, text, createdAt, user });
const include = { user: { select: { id: true, name: true } } };

/** The only way a message enters the chat. Sockets are receive-only. */
export async function postMessage({ user, matchId, text }) {
  await getMatchOrThrow(matchId);
  // Counted before moderation, so blocked messages use up the allowance too.
  await enforceRateLimit(`chat:${user.id}`, CHAT_LIMIT, 'You can send 5 messages every 10 seconds.');
  const { decision } = await moderate(text);
  if (decision === 'BLOCKED') {
    throw new ApiError(422, 'MESSAGE_BLOCKED', 'This message breaks the chat rules, so it was not sent.');
  }
  const message = view(await prisma.chatMessage.create({ data: { matchId, userId: user.id, text }, include }));
  await publish(matchId, { type: 'chat', matchId, message });
  return message;
}

export async function listMessages(matchId, limit) {
  const rows = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include,
  });
  return rows.reverse().map(view);
}
