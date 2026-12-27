import { ApiError, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { publish } from '../realtime/bus.js';
import { getMatchOrThrow } from './matches.js';
import { moderate } from './moderation.js';

export const CHAT_LIMIT = { limit: 5, windowMs: 10_000 };
const REACTION_LIMIT = { limit: 20, windowMs: 10_000 };
export const REACTIONS = ['fire', 'like', 'cricket'];

const include = {
  user: { select: { id: true, name: true } },
  reactions: { select: { userId: true, kind: true } },
};

const countByKind = (reactions) =>
  reactions.reduce((counts, { kind }) => ({ ...counts, [kind]: (counts[kind] ?? 0) + 1 }), {});

/** Counts are public; `mine` is filled in only for the fan who is asking. */
const view = ({ id, matchId, text, teamId, createdAt, user, reactions }, userId) => ({
  id,
  matchId,
  text,
  teamId,
  createdAt,
  user,
  reactions: countByKind(reactions),
  mine: reactions.filter((r) => r.userId === userId).map((r) => r.kind),
});

/** The only way a message enters the chat. Sockets are receive-only. */
export async function postMessage({ user, matchId, text, teamId = null }) {
  const match = await getMatchOrThrow(matchId);
  if (teamId && teamId !== match.homeTeamId && teamId !== match.awayTeamId) {
    throw new ApiError(400, 'INVALID_TEAM', 'That team is not playing in this match.');
  }
  const sender = await prisma.user.findUnique({ where: { id: user.id }, select: { mutedAt: true } });
  if (sender?.mutedAt) throw new ApiError(403, 'MUTED', 'An admin has turned off chat for your account.');
  // Counted before moderation, so blocked messages use up the allowance too.
  await enforceRateLimit(`chat:${user.id}`, CHAT_LIMIT, 'You can send 5 messages every 10 seconds.');
  const { decision } = await moderate(text);
  if (decision === 'BLOCKED') {
    throw new ApiError(422, 'MESSAGE_BLOCKED', 'This message breaks the chat rules, so it was not sent.');
  }
  const created = await prisma.chatMessage.create({ data: { matchId, userId: user.id, text, teamId }, include });
  const message = view(created, user.id);
  await publish(matchId, { type: 'chat', matchId, message });
  return message;
}

export async function listMessages(matchId, limit, userId) {
  const rows = await prisma.chatMessage.findMany({
    where: { matchId },
    orderBy: { createdAt: 'desc' },
    take: limit,
    include,
  });
  return rows.reverse().map((row) => view(row, userId));
}

/** Add this fan's reaction, or take it back if it is already there. */
export async function toggleReaction({ userId, matchId, messageId, kind }) {
  await enforceRateLimit(`react:${userId}`, REACTION_LIMIT, 'Slow down a little.');
  const message = await prisma.chatMessage.findFirst({ where: { id: messageId, matchId }, select: { id: true } });
  if (!message) throw notFound('Message');

  const { count } = await prisma.reaction.deleteMany({ where: { messageId, userId, kind } });
  if (count === 0) {
    await prisma.reaction.createMany({ data: [{ messageId, userId, kind }], skipDuplicates: true });
  }
  const all = await prisma.reaction.findMany({ where: { messageId }, select: { userId: true, kind: true } });
  const reactions = countByKind(all);
  await publish(matchId, { type: 'reaction', matchId, messageId, reactions });
  return { reactions, mine: all.filter((r) => r.userId === userId).map((r) => r.kind) };
}
