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
import { listMessages, postMessage, REACTIONS, toggleReaction } from '../services/chat.js';
import { listCommentary } from '../services/commentary.js';
import { getMatchOrThrow, getScorecard, getSnapshot, listMatches } from '../services/matches.js';
import { getQuestions, PICK_KINDS, submitPick } from '../services/picks.js';
import { getPlayer, getSquads } from '../services/players.js';
import { countOnline } from '../services/presence.js';
import { listSummaries } from '../services/summaries.js';
import { crowdSplit, getLeaderboard, getStanding, listPredictions, submitPrediction } from '../services/predictions.js';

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
const boardQuery = z.object({ game: z.coerce.number().int().min(1).max(INT_MAX / 2).optional() });
const pickBody = z.object({
  kind: z.enum(PICK_KINDS),
  innings: z.number().int().min(1).max(INT_MAX),
  ref: z.number().int().min(0).max(INT_MAX),
  choice: z.string().min(1).max(64),
});
const crowdQuery = z.object({
  innings: z.coerce.number().int().min(1).max(INT_MAX),
  over: z.coerce.number().int().min(1).max(INT_MAX),
});
const predictionBody = z.object({
  innings: z.number().int().min(1).max(INT_MAX),
  over: z.number().int().min(1).max(INT_MAX),
  bucket: z.enum(BUCKETS, `Choose one of ${BUCKETS.join(', ')}.`),
});
const chatBody = z.object({
  text: z.string().trim().min(1, 'Write a message first.').max(280, 'Keep messages to 280 characters.'),
  teamId: z.string().max(64).nullish(),
});
const askBody = z.object({
  question: z.string().trim().min(3, 'Ask a longer question.').max(300, 'Keep questions to 300 characters.'),
});
const simulateBody = z
  .object({
    action: z.enum(['start', 'resume', 'pause', 'restart', 'bowl']).default('start'),
    outcome: z.enum(OUTCOMES).optional(),
  })
  .default({ action: 'start' });

/** Far more than a fan can tap, low enough that a script cannot flood the database. */
const limitAnswers = (kind) => async (req, res, next) => {
  await enforceRateLimit(`${kind}:${req.user.id}`, { limit: 30, windowMs: 60_000 }, 'You are answering too fast.');
  next();
};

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

  router.get('/:id/squads', async (req, res) => res.json(await getSquads(req.params.id)));

  router.get('/:id/players/:playerId', async (req, res) =>
    res.json({ player: await getPlayer(req.params.id, req.params.playerId) }),
  );

  router.get('/:id/crowd', async (req, res) => {
    const query = crowdQuery.parse(req.query);
    await getMatchOrThrow(req.params.id);
    res.json(await crowdSplit({ matchId: req.params.id, ...query }));
  });

  router.get('/:id/commentary', async (req, res) => {
    const query = commentaryQuery.parse(req.query);
    await getMatchOrThrow(req.params.id);
    res.json({ balls: await listCommentary(req.params.id, query) });
  });

  router.post('/:id/predictions', requireAuth, limitAnswers('predict'), async (req, res) => {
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
    const { game } = boardQuery.parse(req.query);
    const [leaderboard, me] = await Promise.all([
      getLeaderboard(req.params.id, game),
      req.user ? getStanding(req.params.id, req.user.id, game) : null,
    ]);
    res.json({ leaderboard, me });
  });

  router.get('/:id/questions', optionalAuth, async (req, res) => {
    await getMatchOrThrow(req.params.id);
    res.json({ questions: await getQuestions(req.params.id, req.user?.id) });
  });

  router.post('/:id/picks', requireAuth, limitAnswers('pick'), async (req, res) => {
    await submitPick({ userId: req.user.id, matchId: req.params.id, ...pickBody.parse(req.body) });
    res.status(201).json({ questions: await getQuestions(req.params.id, req.user.id) });
  });

  router.get('/:id/chat', optionalAuth, async (req, res) => {
    const { limit: take } = z.object({ limit: limit(50, 100) }).parse(req.query);
    await getMatchOrThrow(req.params.id);
    res.json({ messages: await listMessages(req.params.id, take, req.user?.id) });
  });

  router.post('/:id/chat', requireAuth, async (req, res) => {
    const { text, teamId } = chatBody.parse(req.body);
    res.status(201).json({ message: await postMessage({ user: req.user, matchId: req.params.id, text, teamId }) });
  });

  router.post('/:id/chat/:messageId/reactions', requireAuth, async (req, res) => {
    const { kind } = z.object({ kind: z.enum(REACTIONS) }).parse(req.body);
    const messageId = z.uuid().safeParse(req.params.messageId);
    if (!messageId.success) throw notFound('Message');
    res.json(await toggleReaction({ userId: req.user.id, matchId: req.params.id, messageId: messageId.data, kind }));
  });

  router.get('/:id/summaries', async (req, res) => {
    await getMatchOrThrow(req.params.id);
    res.json({ summaries: await listSummaries(req.params.id) });
  });

  router.get('/:id/online', async (req, res) => {
    await getMatchOrThrow(req.params.id);
    res.json({ online: await countOnline(req.params.id) });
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
    if (action === 'restart') await engine.restart();
    else {
      await prisma.match.update({
        where: { id: req.params.id },
        data: { simulatorStatus: action === 'pause' ? 'PAUSED' : 'RUNNING' },
      });
    }
    const { status, lastSeq } = await engine.announceStatus();
    return res.json({ simulator: { status, lastSeq } });
  });

  return router;
}
