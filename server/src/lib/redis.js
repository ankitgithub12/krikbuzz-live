import { Redis } from 'ioredis';
import { config } from '../config.js';
import { logger } from './logger.js';

export function createRedis(options = {}) {
  const client = new Redis(config.REDIS_URL, options);
  client.on('error', (error) => logger.warn({ err: error.message }, 'redis error'));
  return client;
}

/** General commands. Fails fast so an outage turns into errors, not hung requests. */
export const redis = createRedis({ maxRetriesPerRequest: 1 });

export const key = (...parts) => [config.REDIS_PREFIX, ...parts].join(':');
