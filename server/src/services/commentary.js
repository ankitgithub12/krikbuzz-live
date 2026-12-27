import { Queue, Worker } from 'bullmq';
import { z } from 'zod';
import { config } from '../config.js';
import { fallbackCommentary } from '../domain/commentary.js';
import { isNumericallyGrounded } from '../domain/grounding.js';
import { logger } from '../lib/logger.js';
import { prisma } from '../lib/prisma.js';
import { takeToken } from '../lib/rateLimit.js';
import { createRedis } from '../lib/redis.js';
import { publish } from '../realtime/bus.js';
import { ballInclude, toBallEvent } from './balls.js';
import { generateJson, isAiConfigured } from './gemini.js';

const QUEUE = 'commentary';
/** Commentary this late is no longer worth a model call. */
const STALE_MS = 20_000;

const SYSTEM = `You are a cricket commentator. Write one lively line of at most 20 words about the delivery in BALL.
Use only what BALL contains. Name players exactly as written. Do not invent the shot, field position, crowd, score, milestones or any number that is not in BALL.
"runs" are off the bat and "extras" are not. If isWicket is true, make the dismissal the point of the line.`;

const schema = { type: 'object', properties: { line: { type: 'string' } }, required: ['line'] };
const output = z.object({ line: z.string().trim().min(5).max(220).regex(/^[^\n]+$/) });

const factsFor = (event) => ({
  runs: event.runs,
  extras: event.extras,
  extraType: event.extraType,
  isWicket: event.isWicket,
  wicketType: event.wicketType,
  striker: event.striker.name,
  bowler: event.bowler.name,
  dismissedPlayer: event.dismissedPlayer?.name ?? null,
  fielder: event.fielder?.name ?? null,
});

async function writeLine(event) {
  const fallback = { text: fallbackCommentary(event), source: 'FALLBACK' };
  if (!isAiConfigured() || Date.now() - Date.parse(event.timestamp) > STALE_MS) return fallback;
  try {
    if (await takeToken('commentary-ai', { limit: config.COMMENTARY_AI_RPM, windowMs: 60_000 })) return fallback;
    const facts = factsFor(event);
    const { line } = await generateJson({
      model: config.GEMINI_COMMENTARY_MODEL,
      system: SYSTEM,
      prompt: `BALL:\n${JSON.stringify(facts)}`,
      schema,
      output,
    });
    return isNumericallyGrounded(line, facts) ? { text: line, source: 'AI' } : fallback;
  } catch {
    return fallback;
  }
}

export async function createCommentary(matchId, seq) {
  const ball = await prisma.ball.findUnique({ where: { matchId_seq: { matchId, seq } }, include: ballInclude });
  if (!ball || ball.commentary) return;
  const { text, source } = await writeLine(toBallEvent(ball));
  const { count } = await prisma.commentary.createMany({
    data: [{ ballId: ball.id, matchId, seq, text, source }],
    skipDuplicates: true,
  });
  if (count > 0) await publish(matchId, { type: 'commentary', matchId, seq, text, source });
}

let queue;
const getQueue = () =>
  (queue ??= new Queue(QUEUE, {
    connection: createRedis({ maxRetriesPerRequest: null, enableOfflineQueue: false }),
    prefix: config.REDIS_PREFIX,
    defaultJobOptions: {
      attempts: 3,
      backoff: { type: 'exponential', delay: 1000 },
      removeOnComplete: true,
      removeOnFail: 200,
    },
  }));

export async function enqueueCommentary({ matchId, seq }) {
  // The job id makes a repeated enqueue harmless.
  await getQueue().add('ball', { matchId, seq }, { jobId: `${matchId}-${seq}` });
}

/** Queue recent balls whose job was lost, for example while Redis was down. */
async function requeueMissing() {
  const rows = await prisma.ball.findMany({
    where: { commentary: null },
    orderBy: { createdAt: 'desc' },
    take: 60,
    select: { matchId: true, seq: true },
  });
  await Promise.all(rows.map(enqueueCommentary));
}

export function startCommentaryWorker() {
  const worker = new Worker(QUEUE, (job) => createCommentary(job.data.matchId, job.data.seq), {
    connection: createRedis({ maxRetriesPerRequest: null }),
    prefix: config.REDIS_PREFIX,
    concurrency: 4,
  });
  worker.on('failed', (job, error) => logger.error({ job: job?.data, err: error.message }, 'commentary job failed'));
  worker.on('error', (error) => logger.warn({ err: error.message }, 'commentary worker error'));
  worker
    .waitUntilReady()
    .then(() => getQueue().waitUntilReady())
    .then(requeueMissing)
    .catch((error) => logger.warn({ err: error.message }, 'commentary requeue failed'));
  return worker;
}

export const closeCommentaryQueue = () => queue?.close();

export async function listCommentary(matchId, { before, limit }) {
  const rows = await prisma.ball.findMany({
    where: { matchId, ...(before && { seq: { lt: before } }) },
    orderBy: { seq: 'desc' },
    take: limit,
    include: ballInclude,
  });
  return rows.map(toBallEvent);
}
