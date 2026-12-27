import { createPrivateKey, sign } from 'node:crypto';
import { config } from '../config.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { getStandings } from './predictions.js';

/**
 * Browser push with no payload: the push service only wakes the service worker,
 * which then asks this server what to show. Nothing personal passes through the
 * browser vendor, and no payload encryption is needed.
 */
export const publicKey = () => (config.VAPID_PUBLIC_KEY && config.VAPID_PRIVATE_KEY ? config.VAPID_PUBLIC_KEY : null);

/** The server will POST to these addresses, so only real push services are accepted. */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
export function isPushEndpoint(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.some((host) => host.test(url.hostname));
  } catch {
    return false;
  }
}

const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

/** RFC 8292: proves to the push service which server is sending. */
function vapidHeader(endpoint) {
  const point = Buffer.from(config.VAPID_PUBLIC_KEY, 'base64url');
  const key = createPrivateKey({
    format: 'jwk',
    key: {
      kty: 'EC',
      crv: 'P-256',
      d: config.VAPID_PRIVATE_KEY,
      x: point.subarray(1, 33).toString('base64url'),
      y: point.subarray(33).toString('base64url'),
    },
  });
  const body = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
    aud: new URL(endpoint).origin,
    exp: Math.floor(Date.now() / 1000) + 3600,
    sub: config.VAPID_SUBJECT,
  })}`;
  const signature = sign('sha256', Buffer.from(body), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `vapid t=${body}.${signature}, k=${config.VAPID_PUBLIC_KEY}`;
}

async function wake(subscription, notification) {
  const { endpoint } = subscription;
  await prisma.pushSubscription.updateMany({ where: { endpoint }, data: { pending: notification } });
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: vapidHeader(endpoint), TTL: '60', Urgency: 'normal' },
    redirect: 'error',
    signal: AbortSignal.timeout(5000),
  });
  if (res.status === 404 || res.status === 410) await prisma.pushSubscription.deleteMany({ where: { endpoint } });
}

async function notify(where, notification) {
  if (!publicKey()) return;
  const subscriptions = await prisma.pushSubscription.findMany({ where });
  let failed = 0;
  // In batches, so a big crowd does not open thousands of connections at once.
  for (let start = 0; start < subscriptions.length; start += 100) {
    const results = await Promise.allSettled(subscriptions.slice(start, start + 100).map((s) => wake(s, notification)));
    failed += results.filter((r) => r.status === 'rejected').length;
  }
  if (failed) logger.warn({ failed }, 'some alerts were not delivered');
}

const MILESTONES = [50, 100];

export async function alertOnBall(matchId, event, snapshot) {
  if (!publicKey()) return;
  const { innings } = snapshot;
  const score = `${innings.battingTeam.name} ${innings.runs}/${innings.wickets} (${innings.overs} ov)`;
  const url = `/matches/${matchId}`;
  if (event.isWicket) await notify({ wickets: true }, { title: 'Wicket!', body: score, url });

  if (event.runs > 0) {
    const ball = await prisma.ball.findUnique({ where: { matchId_seq: { matchId, seq: event.seq } }, select: { strikerId: true } });
    const batter = [snapshot.striker, snapshot.nonStriker].find((b) => b?.playerId === ball?.strikerId);
    const reached = batter && MILESTONES.find((m) => batter.runs >= m && batter.runs - event.runs < m);
    if (reached) await notify({ wickets: true }, { title: `${reached} for ${batter.name}`, body: score, url });
  }

  const overFinished = event.isLegal && event.ball === 6 && !innings.isComplete;
  if (overFinished) {
    await notify({ reminders: true }, {
      title: 'Predictions are open',
      body: `Over ${snapshot.nextOver.over}: pick your range before the first ball.`,
      url: '/predictions',
    });
  }
}

export async function alertOnRanks(matchId) {
  if (!publicKey()) return;
  const subscriptions = await prisma.pushSubscription.findMany({ where: { ranks: true } });
  if (subscriptions.length === 0) return;
  const standings = await getStandings(matchId);
  for (const subscription of subscriptions) {
    const standing = standings.get(subscription.userId);
    if (!standing || standing.rank === subscription.lastRank) continue;
    const { endpoint, lastRank } = subscription;
    await prisma.pushSubscription.updateMany({ where: { endpoint }, data: { lastRank: standing.rank } });
    if (lastRank === null) continue;
    await notify({ endpoint }, {
      title: standing.rank < lastRank ? 'You moved up' : 'Your rank changed',
      body: `You are now ranked ${standing.rank} with ${standing.points} points.`,
      url: '/leaderboard',
    });
  }
}
