/** Commentary worker as its own process. Set WORKER_INLINE=false on the API when using it. */
import { logger } from './lib/logger.js';
import { closeCommentaryQueue, startCommentaryWorker } from './services/commentary.js';

const worker = startCommentaryWorker();
logger.info('commentary worker started');

async function shutdown() {
  await worker.close();
  await closeCommentaryQueue();
  process.exit(0);
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
