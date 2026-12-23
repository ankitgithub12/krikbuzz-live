import { randomUUID } from 'node:crypto';
import { ApiError } from './errors.js';
import { key, redis } from './redis.js';

/** Sliding window. Atomic, so parallel requests on any server share one count. */
const SCRIPT = `
local now = redis.call('TIME')
local ms = now[1] * 1000 + math.floor(now[2] / 1000)
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', ms - ARGV[1])
if redis.call('ZCARD', KEYS[1]) >= tonumber(ARGV[2]) then
  local oldest = redis.call('ZRANGE', KEYS[1], 0, 0, 'WITHSCORES')
  return math.max(1, oldest[2] + ARGV[1] - ms)
end
redis.call('ZADD', KEYS[1], ms, ARGV[3])
redis.call('PEXPIRE', KEYS[1], ARGV[1])
return 0`;

/** @returns {Promise<number>} 0 when allowed, otherwise milliseconds to wait */
export async function takeToken(bucket, { limit, windowMs }) {
  return Number(await redis.eval(SCRIPT, 1, key('rate', bucket), windowMs, limit, randomUUID()));
}

export async function enforceRateLimit(bucket, options, message = 'Too many requests.') {
  const waitMs = await takeToken(bucket, options);
  if (waitMs > 0) {
    const retryAfter = Math.ceil(waitMs / 1000);
    throw new ApiError(429, 'RATE_LIMITED', `${message} Try again in ${retryAfter}s.`, { retryAfter });
  }
}
