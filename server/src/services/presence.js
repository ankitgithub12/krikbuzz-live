import { randomUUID } from 'node:crypto';
import { key, redis } from '../lib/redis.js';

/** Each server reports its own connections; the total is read from Redis, so it spans instances. */
const instance = randomUUID();
export const REPORT_EVERY_MS = 5_000;
/** A server that has stopped reporting is no longer counted. */
const STALE_MS = 3 * REPORT_EVERY_MS;

const presenceKey = (matchId) => key('online', matchId);

export async function reportOnline(matchId, count) {
  await redis
    .multi()
    .hset(presenceKey(matchId), instance, `${count}:${Date.now()}`)
    .pexpire(presenceKey(matchId), STALE_MS)
    .exec();
}

export async function countOnline(matchId) {
  const reports = await redis.hvals(presenceKey(matchId));
  return reports.reduce((sum, report) => {
    const [count, at] = report.split(':').map(Number);
    return Date.now() - at < STALE_MS ? sum + count : sum;
  }, 0);
}
