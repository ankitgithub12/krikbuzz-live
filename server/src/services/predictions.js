import { BALLS_PER_OVER } from '../domain/cricket.js';
import { BUCKETS, POINTS, bucketForRuns, pointsFor, predictionWindow } from '../domain/predictions.js';
import { ApiError, notFound } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';
import { key, redis } from '../lib/redis.js';
import { settlePicks } from './picks.js';

const INT_MAX = 2_147_483_647;

const view = (p) => ({
  id: p.id,
  matchId: p.matchId,
  innings: p.inningsNumber,
  over: p.over,
  bucket: p.bucket,
  status: p.status,
  createdAt: p.createdAt,
  actualRuns: p.score?.actualRuns ?? null,
  actualBucket: p.score?.actualBucket ?? null,
  points: p.score?.points ?? null,
  bonus: p.score?.bonus ?? null,
});

export async function submitPrediction({ userId, matchId, innings, over, bucket }) {
  try {
    const created = await prisma.$transaction(async (tx) => {
      // Share lock: waits for a ball being stored, and holds back the next one.
      const [match] = await tx.$queryRaw`
        SELECT id, "oversPerInnings" FROM "Match" WHERE id = ${matchId} FOR SHARE`;
      if (!match) throw notFound('Match');

      const latest = await tx.innings.findFirst({ where: { matchId }, orderBy: { number: 'desc' } });
      const started = latest
        ? await tx.ball.aggregate({ where: { inningsId: latest.id }, _max: { over: true } })
        : null;
      const window = predictionWindow({
        innings,
        over,
        maxOvers: match.oversPerInnings,
        current: latest && {
          number: latest.number,
          isComplete: latest.status === 'COMPLETED',
          lastStartedOver: started._max.over ?? 0,
        },
      });
      if (window === 'INVALID') {
        throw new ApiError(400, 'INVALID_OVER', 'That over is not open for predictions.');
      }
      if (window === 'LOCKED') {
        throw new ApiError(409, 'PREDICTION_LOCKED', 'That over has already started. Predict the next one.');
      }
      return tx.prediction.create({ data: { userId, matchId, inningsNumber: innings, over, bucket } });
    });
    return view(created);
  } catch (error) {
    if (error.code === 'P2002') {
      throw new ApiError(409, 'DUPLICATE_PREDICTION', 'You have already predicted this over.');
    }
    throw error;
  }
}

/** How many fans picked each range for one over. Counts only, no names. */
export async function crowdSplit({ matchId, innings, over }) {
  const groups = await prisma.prediction.groupBy({
    by: ['bucket'],
    where: { matchId, inningsNumber: innings, over },
    _count: true,
  });
  const buckets = Object.fromEntries(BUCKETS.map((b) => [b, groups.find((g) => g.bucket === b)?._count ?? 0]));
  return { total: Object.values(buckets).reduce((a, b) => a + b, 0), buckets };
}

/** Runs of predictions that earned points, over scores listed newest first. */
function streaks(points) {
  let current = 0;
  let best = 0;
  let run = 0;
  let unbroken = true;
  for (const value of points) {
    run = value > 0 ? run + 1 : 0;
    best = Math.max(best, run);
    if (value === 0) unbroken = false;
    else if (unbroken) current += 1;
  }
  return { streak: current, bestStreak: best };
}

export async function listPredictions({ userId, matchId, limit = 50 }) {
  const [rows, scores] = await Promise.all([
    prisma.prediction.findMany({
      where: { userId, matchId },
      orderBy: [{ inningsNumber: 'desc' }, { over: 'desc' }],
      take: limit,
      include: { score: true },
    }),
    prisma.predictionScore.findMany({
      where: { userId, matchId },
      orderBy: [{ prediction: { inningsNumber: 'desc' } }, { prediction: { over: 'desc' } }],
      select: { points: true, bonus: true },
    }),
  ]);
  const extra = await prisma.pick.aggregate({ where: { userId, matchId }, _sum: { points: true } });
  const points = scores.map((s) => s.points);
  return {
    predictions: rows.map(view),
    summary: {
      points: scores.reduce((sum, s) => sum + s.points + s.bonus, extra._sum.points ?? 0),
      scored: points.length,
      exact: points.filter((p) => p === POINTS.EXACT).length,
      ...streaks(points),
    },
  };
}

/** Every third scoring prediction in a row earns extra. */
export const STREAK = { length: 3, bonus: 5 };

async function awardStreaks(tx, matchId, scored) {
  for (const row of scored.filter((r) => r.points > 0)) {
    const history = await tx.predictionScore.findMany({
      where: {
        userId: row.userId,
        matchId,
        prediction: {
          OR: [
            { inningsNumber: { lt: row.innings } },
            { inningsNumber: row.innings, over: { lte: row.over } },
          ],
        },
      },
      orderBy: [{ prediction: { inningsNumber: 'desc' } }, { prediction: { over: 'desc' } }],
      select: { points: true },
    });
    const broken = history.findIndex((h) => h.points === 0);
    const run = broken === -1 ? history.length : broken;
    if (run % STREAK.length !== 0) continue;
    await tx.predictionScore.update({ where: { predictionId: row.predictionId }, data: { bonus: STREAK.bonus } });
    row.bonus = STREAK.bonus;
  }
}

/** Score every pending prediction for one finished over. Safe to run twice or in parallel. */
async function settleOver({ matchId, inningsNumber, over, runs }) {
  const actual = bucketForRuns(runs);
  const [a, b, c] = BUCKETS.map((bucket) => pointsFor(bucket, actual));
  return prisma.$transaction(async (tx) => {
    const scored = await tx.$queryRaw`
      INSERT INTO "PredictionScore" (id, "predictionId", "userId", "matchId", "actualRuns", "actualBucket", points)
      SELECT gen_random_uuid(), p.id, p."userId", p."matchId", ${runs}::int, ${actual},
             CASE p.bucket WHEN ${BUCKETS[0]} THEN ${a}::int WHEN ${BUCKETS[1]} THEN ${b}::int ELSE ${c}::int END
      FROM "Prediction" p
      WHERE p."matchId" = ${matchId} AND p."inningsNumber" = ${inningsNumber} AND p.over = ${over}
        AND p.status = 'PENDING'
      ON CONFLICT ("predictionId") DO NOTHING
      RETURNING "predictionId", "userId", points`;
    await tx.prediction.updateMany({
      where: { matchId, inningsNumber, over, status: 'PENDING' },
      data: { status: 'SCORED' },
    });
    const rows = scored.map((s) => ({ ...s, bonus: 0, innings: inningsNumber, over, actualRuns: runs, actualBucket: actual }));
    await awardStreaks(tx, matchId, rows);
    return rows.map(({ predictionId: _id, ...row }) => row);
  });
}

/**
 * Settle everything that can be settled. Looking for pending predictions
 * instead of trusting one "over finished" event means a crash between storing
 * the ball and scoring is repaired on the next call.
 */
export async function settlePredictions(matchId) {
  const groups = await prisma.prediction.groupBy({
    by: ['inningsNumber', 'over'],
    where: { matchId, status: 'PENDING' },
    // Oldest first, so a streak is counted in the order it happened.
    orderBy: [{ inningsNumber: 'asc' }, { over: 'asc' }],
  });
  const results = [];
  for (const { inningsNumber, over } of groups) {
    const innings = await prisma.innings.findUnique({ where: { matchId_number: { matchId, number: inningsNumber } } });
    if (!innings) continue;
    const balls = await prisma.ball.findMany({
      where: { matchId, inningsNumber, over },
      select: { runs: true, extras: true, isLegal: true },
    });
    const legal = balls.filter((b) => b.isLegal).length;
    if (legal < BALLS_PER_OVER && innings.status !== 'COMPLETED') continue;
    if (balls.length === 0) {
      // The innings ended first, so this over was never bowled.
      await prisma.prediction.updateMany({
        where: { matchId, inningsNumber, over, status: 'PENDING' },
        data: { status: 'VOID' },
      });
      continue;
    }
    const runs = balls.reduce((sum, b) => sum + b.runs + b.extras, 0);
    results.push(...(await settleOver({ matchId, inningsNumber, over, runs })));
  }
  if (results.length > 0) await forgetBoards(matchId);
  return results;
}

/** Score the other questions too. True if the standings changed. */
export async function settleQuestions(matchId) {
  const scored = await settlePicks(matchId);
  if (scored > 0) await forgetBoards(matchId);
  return scored > 0;
}

/** Drop the cached tables for all games and for the game being played. */
async function forgetBoards(matchId) {
  const latest = await prisma.innings.findFirst({ where: { matchId }, orderBy: { number: 'desc' } });
  const game = latest ? gameOf(latest.number) : 1;
  const keys = [undefined, game, game - 1].filter((g) => g !== 0).map((g) => boardKey(matchId, g));
  await redis.del(...keys).catch(() => {});
}

/** A game is one pair of innings: 1-2 are game 1, 3-4 are game 2. */
const gameOf = (inningsNumber) => Math.ceil(inningsNumber / 2);

const boardKey = (matchId, game) => key('leaderboard', matchId, game ?? 'all');

/** Every fan's totals, for all games or for one, ranked. */
function rankings(matchId, game) {
  const [from, to] = game ? [game * 2 - 1, game * 2] : [1, INT_MAX];
  return prisma.$queryRaw`
    WITH scored AS (
      SELECT s."userId", s.points, s.bonus, p."inningsNumber",
             -- Misses at or after this over: none means it is part of the current streak.
             COUNT(*) FILTER (WHERE s.points = 0)
               OVER (PARTITION BY s."userId" ORDER BY p."inningsNumber" DESC, p.over DESC) AS misses
      FROM "PredictionScore" s JOIN "Prediction" p ON p.id = s."predictionId"
      WHERE s."matchId" = ${matchId} AND p."inningsNumber" BETWEEN ${from}::int AND ${to}::int),
    overs AS (
      SELECT "userId", SUM(points + bonus)::int AS points, COUNT(*)::int AS predictions,
             COUNT(*) FILTER (WHERE points = ${POINTS.EXACT}::int)::int AS exact,
             COUNT(*) FILTER (WHERE misses = 0)::int AS streak,
             COUNT(DISTINCT ("inningsNumber" + 1) / 2)::int AS games
      FROM scored GROUP BY "userId"),
    questions AS (
      SELECT "userId", SUM(points)::int AS points
      FROM "Pick"
      WHERE "matchId" = ${matchId} AND status = 'SCORED' AND "inningsNumber" BETWEEN ${from}::int AND ${to}::int
      GROUP BY "userId"),
    totals AS (
      SELECT "userId", COALESCE(o.points, 0) + COALESCE(q.points, 0) AS points,
             COALESCE(o.predictions, 0) AS predictions, COALESCE(o.exact, 0) AS exact,
             COALESCE(o.streak, 0) AS streak, COALESCE(o.games, 0) AS games
      FROM overs o FULL OUTER JOIN questions q USING ("userId"))
    SELECT RANK() OVER (ORDER BY t.points DESC)::int AS rank, t."userId", u.name,
           t.points, t.predictions, t.exact, t.streak, t.games
    FROM totals t JOIN "User" u ON u.id = t."userId"
    ORDER BY t.points DESC, t.exact DESC, u.name`;
}

export async function getLeaderboard(matchId, game) {
  const cacheKey = boardKey(matchId, game);
  const cached = await redis.get(cacheKey).catch(() => null);
  if (cached) return JSON.parse(cached);
  const rows = (await rankings(matchId, game)).slice(0, 100);
  await redis.set(cacheKey, JSON.stringify(rows), 'EX', 5).catch(() => {});
  return rows;
}

/** Every fan's row by user id. */
export async function getStandings(matchId) {
  return new Map((await rankings(matchId)).map((row) => [row.userId, row]));
}

/** A fan's own row, even when they are outside the visible top 100. */
export async function getStanding(matchId, userId, game) {
  const rows = await rankings(matchId, game);
  const row = rows.find((r) => r.userId === userId);
  if (!row) return null;
  const { rank, points, predictions, exact, streak } = row;
  return { rank, points, predictions, exact, streak, fans: rows.length };
}
