import { config } from './config.js';
import { logger } from './lib/logger.js';
import { prisma } from './lib/prisma.js';
import { redis } from './lib/redis.js';
import { createServer } from './server.js';
import { closeCommentaryQueue, startCommentaryWorker } from './services/commentary.js';
import { isAiConfigured } from './services/gemini.js';

const server = await createServer();
if (server.engines.size === 0) logger.warn('no matches in the database: run `npm run db:seed`');
if (!isAiConfigured()) {
  logger.warn(
    config.MODERATION_REQUIRED
      ? 'GEMINI_API_KEY is not set: chat messages will be refused, commentary and answers use the rule-based fallback'
      : 'GEMINI_API_KEY is not set: chat uses the word filter only, commentary and answers use the rule-based fallback',
  );
}
const worker = config.WORKER_INLINE ? startCommentaryWorker() : null;
const port = await server.listen(config.PORT);
logger.info(`Krikbuzz Live API on http://localhost:${port}`);

let closing = false;
async function shutdown(signal) {
  if (closing) return;
  closing = true;
  logger.info(`${signal} received, shutting down`);
  setTimeout(() => process.exit(1), 10_000).unref();
  await server.close();
  await worker?.close();
  await closeCommentaryQueue();
  await Promise.allSettled([prisma.$disconnect(), redis.quit()]);
  process.exit(0);
}
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
