import { logger } from '../lib/logger.js';
import { createRedis, key, redis } from '../lib/redis.js';

const channel = (matchId) => key('match', matchId);

/**
 * Tell every server process about a match event. Losing one is never fatal:
 * balls are repaired from PostgreSQL, everything else can be fetched over REST.
 */
export async function publish(matchId, event) {
  try {
    await redis.publish(channel(matchId), JSON.stringify(event));
  } catch (error) {
    logger.warn({ err: error.message, type: event.type }, 'publish failed');
  }
}

/** @returns {Promise<() => Promise<void>>} unsubscribe */
export async function subscribe(onEvent, onReconnect) {
  const subscriber = createRedis();
  let connected = false;
  subscriber.on('pmessage', (_pattern, _channel, message) => {
    const event = JSON.parse(message);
    onEvent(event.matchId, event);
  });
  subscriber.on('ready', () => {
    if (connected) onReconnect();
    connected = true;
  });
  await subscriber.psubscribe(channel('*'));
  return () => subscriber.quit();
}
