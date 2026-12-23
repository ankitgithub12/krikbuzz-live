import { Router } from 'express';
import { z } from 'zod';
import { BUCKETS } from '../domain/predictions.js';
import { OUTCOMES } from '../domain/simulator.js';
import { notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { enforceRateLimit } from '../lib/rateLimit.js';
import { optionalAuth, requireAdmin, requireAuth } from '../middleware/auth.js';
import { askTheMatch } from '../services/ask.js';
import { fetchBallEvents, fetchRecentBallEvents } from '../services/balls.js';
import { listMessages, postMessage } from '../services/chat.js';
import { listCommentary } from '../services/commentary.js';
import { getMatchOrThrow, getScorecard, getSnapshot, listMatches } from '../services/matches.js';
import { getLeaderboard, getStanding, listPredictions, submitPrediction } from '../services/predictions.js';

const MAX_BALLS = 1000;
const INT_MAX = 2_147_483_647;

const limit = (fallback, max) => z.coerce.number().int().min(1).max(max).default(fallback);
const ballsQuery = z.object({
  since: z.coerce.number().int().min(0).max(INT_MAX).optional(),
  limit: limit(MAX_BALLS, MAX_BALLS),
});
const commentaryQuery = z.object({
  before: z.coerce.number().int().min(1).max(INT_MAX).optional(),
  limit: limit(30, 100),
});
const predictionBody = z.object({
  innings: z.number().int().min(1).max(INT_MAX),
  over: z.number().int().min(1).max(INT_MAX),
  bucket: z.enum(BUCKETS, `Choose one of ${BUCKETS.join(', ')}.`),
});
const chatBody = z.object({
  text: z.string().trim().min(1, 'Write a message first.').max(280, 'Keep messages to 280 characters.'),
});
const askBody = z.object({
  question: z.string().trim().min(3, 'Ask a longer question.').max(300, 'Keep questions to 300 characters.'),
});
const simulateBody = z
  .object({
    action: z.enum(['start', 'resume', 'pause', 'bowl']).default('start'),
    outcome: z.enum(OUTCOMES).optional(),
  })
  .default({ action: 'start' });

/** @param {Map<string, object>} engines running engines by match id */
export function matchesRouter(engines) {
  const router = Router();

  router.get('/', async (req, res) => res.json({ matches: await listMatches() }));

  router.get('/:id', async (req, res) => res.json({ match: await getSnapshot(req.params.id) }));

  router.get('/:id/scorecard', async (req, res) => res.json(await getScorecard(req.params.id)));

  /**
   * With `since`: the balls after it, oldest first. At most 1000 per call, so
   * ask again with the last seq when X-Has-More is true.
   * Without it: the most recent balls.
   */
  router.get('/:id/balls', async (req, res) => {
    const { since, limit: take } = ballsQuery.parse(req.query);
    await getMatchOrThrow(req.params.id);
    if (since === undefined) return res.json({ balls: await fetchRecentBallEvents(req.params.id, take) });
    const balls = await fetchBallEvents(req.params.id, since, undefined, take + 1);
    res.set('X-Has-More', String(balls.length > take));
    return res.json({ balls: balls.slice(0, take) });
  });

  router.get('/:id/commentary', async (req, res) => {
    const query = commentaryQuery.parse(req.query);
    await getMatchOrThrow(req.params.id);
    res.json({ balls: await listCommentary(req.params.id, query) });
  });

  router.post('/:id/predictions', requireAuth, async (req, res) => {
    const body = predictionBody.parse(req.body);
    const prediction = await submitPrediction({ userId: req.user.id, matchId: req.params.id, ...body });
    res.status(201).json({ prediction });
  });

  router.get('/:id/predictions', requireAuth, async (req, res) => {
    await getMatchOrThrow(req.params.id);
    res.json(await listPredictions({ userId: req.user.id, matchId: req.params.id }));
  });

  router.get('/:id/leaderboard', optionalAuth, async (req, res) => {
    await getMatchOrThrow(req.params.id);
    const [leaderboard, me] = await Promise.all([
      getLeaderboard(req.params.id),
      req.user ? getStanding(req.params.id, req.user.id) : null,
    ]);
    res.json({ leaderboard, me });
  });

  router.get('/:id/chat', async (req, res) => {
    const { limit: take } = z.object({ limit: limit(50, 100) }).parse(req.query);
    await getMatchOrThrow(req.params.id);
    res.json({ messages: await listMessages(req.params.id, take) });
  });

  router.post('/:id/chat', requireAuth, async (req, res) => {
    const { text } = chatBody.parse(req.body);
    res.status(201).json({ message: await postMessage({ user: req.user, matchId: req.params.id, text }) });
  });

  router.post('/:id/ask', requireAuth, async (req, res) => {
    const { question } = askBody.parse(req.body);
    await enforceRateLimit(`ask:${req.user.id}`, { limit: 10, windowMs: 60_000 }, 'You can ask 10 questions a minute.');
    res.json({ answer: await askTheMatch(req.params.id, question) });
  });

  router.post('/:id/simulate', requireAuth, requireAdmin, async (req, res) => {
    const { action, outcome } = simulateBody.parse(req.body);
    const engine = engines.get(req.params.id);
    if (!engine) throw notFound('Match');
    if (action === 'bowl') return res.json({ ball: await engine.bowl({ outcome }) });
    await prisma.match.update({
      where: { id: req.params.id },
      data: { simulatorStatus: action === 'pause' ? 'PAUSED' : 'RUNNING' },
    });
    const { status, lastSeq } = await engine.announceStatus();
    return res.json({ simulator: { status, lastSeq } });
  });

  return router;
}
